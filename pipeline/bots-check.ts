// Do bots built from a player's earlier matches stand where the player stood in the next match?
// Each match is compared with that player's earlier matches only, and with other teams' players of the same agent.
// Usage: npm run check:bots   (each map and side runs in its own worker)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import {
  ANYONE,
  dice,
  Floor,
  hideSmall,
  makeBots,
  play,
  STEP,
  STEPS,
  thin,
  toLog,
  type BotTeam,
  type Typical
} from '../src/bots.ts';
import { loadSeen, mapData, type Seen } from './bot-data.ts';
import { add, chance, placesAt, total, type Counts } from './bots.ts';
import { MAPS } from './map-counts.ts';

const MIN = 15,
  SIM = 800,
  EVERY = 14,
  PARTS = MAPS.flatMap((map) => [`${map}|attack`, `${map}|defend`]),
  floors = new Map(Object.entries(mapData.maps).map(([m, v]) => [m, new Floor(v)]));
const key = (s: Seen) => `${s.map}|${s.side}|${s.agent}`;
type Sum = { n: number; own: number; bots: number; league: number; hitOwn: number; hitLeague: number };
const zero = (): Sum => ({ n: 0, own: 0, bots: 0, league: 0, hitOwn: 0, hitLeague: 0 }),
  sums = new Map<string, Sum>(),
  note = (k: string, a: number, bot: number, b: number, h: boolean, l: boolean) => {
    const s = sums.get(k) ?? zero();
    sums.set(k, s);
    s.n++;
    s.own -= Math.log(a);
    s.bots -= Math.log(bot);
    s.league -= Math.log(b);
    s.hitOwn += +h;
    s.hitLeague += +l;
  };
const best = (m: Counts) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0];
let asked = 0; // playing rounds is slow, so one player match in fourteen is tested, with enough rounds to be steady
const matches = new Set<string>(), gains = new Map<string, number[]>(), rates: [real: number, bots: number][] = [];
const work = (groups: Map<string, Seen[]>) => {
  for (const [k, list] of groups) {
    const [version, side] = k.split('|'), { near, places: { length: places } } = mapData.maps[version],
      floor = floors.get(version)!;
    const all = placesAt(list.map((s) => s.walk), near);
    for (const [who, mine] of Map.groupBy(list, (s) => `${s.team}|${s.player}`)) {
      const [team] = who.split('|');
      const byGame = [...Map.groupBy(mine, (s) => s.game).values()].sort((a, b) => a[0].date.localeCompare(b[0].date));
      // Other teams only, so the comparison never contains the player's own team.
      const others = list.filter((s) => s.team !== team),
        same = placesAt(list.filter((s) => s.team === team).map((s) => s.walk), near);
      if (others.length < 50) continue;
      // The same files as in the app: small numbers are hidden in each match, and everyone together fills the gaps.
      const names: string[] = [], index = (a: string) => {
        const i = names.indexOf(a);
        return i >= 0 ? i : names.push(a) - 1;
      };
      const together = thin(toLog(others, near, index)), agent = list[0].agent,
        everyone = { [agent]: together, [ANYONE]: together },
        typical: Typical = { abilities: names, uses: { [agent]: together.uses } };
      const league = all.map((m, i) => {
        const o = new Map(m);
        for (const [p, n] of same[i]) add(o, p, -n);
        return o;
      });
      byGame.forEach((game, i) => {
        const past = byGame.slice(0, i).flat().filter((s) => s.agent === game[0].agent);
        if (past.length < MIN || game[0].date < '2026' || asked++ % EVERY) return;
        const own = placesAt(past.map((s) => s.walk), near),
          abilities = [...new Set(past.flatMap((s) => s.uses.map((u) => u.ability)))];
        // The same bots as in the app: play many rounds from the earlier matches and count where they stood.
        const data = {
          team,
          map: version,
          side,
          abilities,
          matches: [...Map.groupBy(past, (s) => s.game).values()].map((g) => ({
            id: '',
            date: '',
            foe: '',
            rounds: g.length,
            players: { [game[0].player]: hideSmall(toLog(g, near, (a) => abilities.indexOf(a))) }
          }))
        } as BotTeam;
        const [bot] = makeBots(data, data.matches, [game[0].player], everyone, {}, typical),
          roll = dice(1),
          acted = Array.from({ length: STEPS }, () => new Map<number, number>()),
          used = new Map<string, number>();
        if (!bot) return;
        for (let n = 0; n < SIM; n++) {
          const run = play(bot, floor, near, roll);
          for (let s = 0; s < STEPS; s++) add(acted[s], near[run.path[s * STEP * 2]]);
          for (const c of run.calls) used.set(c.ability, (used.get(c.ability) ?? 0) + 1);
        }
        for (const a of abilities) rates.push([
          past.filter((s) => s.uses.some((u) => u.ability === a)).length / past.length, (used.get(a) ?? 0) / SIM
        ]);
        matches.add(`${game[0].game}|${who}`);
        for (const s of game) s.walk.forEach((c, step) => {
          if (c === null || total(league[step]) < 50) return;
          const p = near[c],
            a = chance(own[step], league[step], p, places),
            b = chance(undefined, league[step], p, places);
          const d = chance(acted[step], league[step], p, places),
            h = best(own[step]) === p,
            l = best(league[step]) === p;
          for (const n of ['all', side, `${side} ${String(step * STEP).padStart(2, '0')} s`]) note(n, a, d, b, h, l);
          const g = gains.get(s.game) ?? [];
          gains.set(s.game, g);
          g.push(Math.log(d) - Math.log(b));
        });
      });
    }
  }
};
if (!isMainThread) {
  // Lotus from before patch 12.05 has another A side and no 2026 test matches of its own.
  work(Map.groupBy(loadSeen(workerData as string), key));
  parentPort!.postMessage({ sums: [...sums], matches: [...matches], gains: [...gains], rates });
} else {
  await Promise.all(PARTS.map((part) => new Promise<void>((done, fail) => new Worker(
    new URL(import.meta.url),
    { workerData: part }
  ).on('error', fail).on(
    'message',
    (m: { sums: [string, Sum][]; matches: string[]; gains: [string, number[]][]; rates: [number, number][] }) => {
      for (const [k, s] of m.sums) {
        const a = sums.get(k) ?? zero();
        sums.set(k, a);
        for (const f of Object.keys(s) as (keyof Sum)[]) a[f] += s[f];
      }
      for (const x of m.matches) matches.add(x);
      for (const [k, g] of m.gains) gains.set(k, [...(gains.get(k) ?? []), ...g]);
      rates.push(...m.rates);
      done();
    }
  ))));
  const pct = (v: number) => `${(100 * v).toFixed(1)}%`;
  console.log(`${matches.size} player matches in 2026, each with at least ${MIN} earlier rounds`);
  console.table(Object.fromEntries([...sums].sort((a, b) => a[0].localeCompare(b[0])).map(([k, s]) => [
    k,
    {
      steps: s.n,
      'bots error': (s.bots / s.n).toFixed(3),
      'counts error': (s.own / s.n).toFixed(3),
      'other teams error': (s.league / s.n).toFixed(3),
      'bots lower by': pct(1 - s.bots / s.league),
      'usual place right': pct(s.hitOwn / s.n),
      'other teams right': pct(s.hitLeague / s.n)
    }
  ])));
  const per = [...gains.values()].map((g) => g.reduce((a, b) => a + b, 0) / g.length);
  console.log(`Better than other teams in ${per.filter((g) => g > 0).length} of ${per.length} maps`);
  console.log(`Ability used in a round, past and bots: average difference ${pct(rates.reduce((s, [a, b]) => s
    + Math.abs(a - b), 0) / rates.length)}`);
}
