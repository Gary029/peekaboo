// Forward checks for ability timing and starting guns. No round-level evidence is published.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { lineups, MAPS, mapVersion } from './map-counts.ts';
import { chance } from './watch.ts';
import type { Round, SeriesResult } from './types.ts';
import { requireTiming, type GearRound } from './read-gear.ts';

export type { GearRound } from './read-gear.ts';

type Side = 'attack' | 'defend';
export type GearFile = { series: string; rounds: GearRound[] };
export type GameInfo = { game_id: string; session: string; title: string; session_valid: string; patch: string };
type Use = { ability: string; t: number };
type Observation = {
  key: string;
  league: string;
  team: string;
  end: number;
  uses: Use[];
  guns: string[];
  gearComplete: boolean
};
type Pending = { end: number; time: string[]; guns: string[] };
type TimeTest = { before: number; next: number; others: number };
type Recurrence = { tests: number; back: number; share: number | null };
export type Result = {
  time: { tests: number; before: number | null; next: number | null; others: number | null };
  timeSurprises: Recurrence;
  gunSurprises: Recurrence
};

export const timeBand = (t: number): number => t < 0 ? 0 : t < 15 ? 1 : t < 30 ? 2 : t < 60 ? 3 : 4;
const GUNS = [
  'classic',
  'shorty',
  'frenzy',
  'ghost',
  'sheriff',
  'stinger',
  'spectre',
  'bucky',
  'judge',
  'bulldog',
  'guardian',
  'phantom',
  'vandal',
  'marshal',
  'outlaw',
  'operator',
  'ares',
  'odin'
];
const RARE_GUNS = new Set(['operator', 'outlaw', 'marshal', 'odin', 'ares', 'judge', 'bucky']);

/** A primary takes precedence over a sidearm; ambiguous multiple guns are not guessed. */
export function mainGun(items: string[]): string | null {
  const guns = [...new Set(items.filter((i) => GUNS.includes(i)))], primary = guns.filter((i) => GUNS.indexOf(i) >= 5);
  return primary.length === 1 ? primary[0] : primary.length > 1 ? null : guns.length === 1 ? guns[0] : null;
}

const add = <T>(m: Map<string, T[]>, k: string, value: T) => {
  const a = m.get(k);
  if (a) a.push(value); else m.set(k, [value]);
};
const mean = (a: number[]): number | null => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const summary = (tests: number, back: number): Recurrence => ({ tests, back, share: tests ? back / tests : null });
const abilityKey = (ability: string, band: number) => JSON.stringify([ability, band]);

/** Each game is evaluated using only games with an earlier start time. */
export function checkGear(rounds: Round[], gear: GearFile[], info: GameInfo[]): Result {
  const metadata = new Map(info.filter((i) => i.title === 'val' && i.session_valid
    === 'True').map((i) => [`${i.game_id}|${i.session}`, i]));
  const eligible = rounds.filter((r) => {
    const meta = metadata.get(`${r.game}|${r.session}`);
    return meta && MAPS.includes(r.map) && mapVersion(r.map, meta.patch) === r.map
      && Number.isFinite(Date.parse(r.date));
  });
  const equipment = new Map(gear.flatMap((f) => f.rounds.map((r) => [
    `${f.series}|${r.game}|${r.session}|${r.round}`,
    r
  ] as const)));
  for (const r of eligible) requireTiming(equipment.get(`${r.series}|${r.game}|${r.session}|${r.round}`));
  const games = [...Map.groupBy(eligible, (r) => `${r.series}|${r.game}|${r.session}`).values()].map((rs) => ({
    time: Math.min(...rs.map((r) => Date.parse(r.date))), end: Math.max(...rs.map((r) => {
      const live = Date.parse(equipment.get(`${r.series}|${r.game}|${r.session}|${r.round}`)!.liveAt);
      return r.end === null || !Number.isFinite(r.end) || live < Date.parse(r.date) ? Infinity : live + r.end * 1000
        + 100;
    })), rounds: rs,
  })).sort((a, b) => a.time - b.time);
  const own = new Map<string, Observation[]>(),
    league = new Map<string, Observation[]>(),
    pending = new Map<string, Pending>();
  const timeTests: TimeTest[] = [];
  let timeN = 0, timeBack = 0, gunN = 0, gunBack = 0;

  for (const [start, batch] of Map.groupBy(games, (g) => g.time)) {
    const observations: Observation[] = [];
    for (const game of batch) {
      const played = lineups(game.rounds), first = game.rounds[0];
      for (const r of game.rounds) {
        const g = equipment.get(`${r.series}|${r.game}|${r.session}|${r.round}`)!;
        for (const [player, p] of Object.entries(g.roster)) {
          const key = `${r.game}|${p.team}`;
          let who = played.get(key);
          if (!who) played.set(key, (who = new Map()));
          if (p.agent || !who.has(player)) who.set(player, p.agent);
        }
        for (const c of g.firstCasts) {
          const key = `${r.game}|${c.team}`;
          let who = played.get(key);
          if (!who) played.set(key, (who = new Map()));
          if (c.agent || !who.has(c.player)) who.set(c.player, c.agent);
        }
      }
      for (const side of ['attack', 'defend'] as Side[]) {
        const teams = new Set(game.rounds.map((r) => r[side].team));
        for (const team of teams) for (const [player, agent] of played.get(`${first.game}|${team}`) ?? []) {
          if (!agent) continue;
          const rs = game.rounds.filter((r) => r[side].team === team), uses: Use[] = [], guns: string[] = [];
          let gearComplete = true;
          for (const r of rs) {
            const g = equipment.get(`${r.series}|${r.game}|${r.session}|${r.round}`)!;
            for (const c of g.firstCasts) if (c.team === team && c.player === player && c.agent
              === agent) uses.push({ ability: c.ability, t: c.t });
            if (r.round === 1 || r.round === 13) continue;
            if (!g || !g.teams[team] || !g.players[player]) {
              gearComplete = false;
              continue;
            }
            if (g.teams[team].loadout < 19000) continue;
            const gun = mainGun(g.players[player].start);
            if (gun) guns.push(gun); else gearComplete = false;
          }
          const key = JSON.stringify([player, first.map, side, agent]),
            group = JSON.stringify([first.map, side, agent]);
          observations.push({ key, league: group, team, end: game.end, uses, guns, gearComplete });
        }
      }
    }
    const counts = new Map<string, number>();
    for (const o of observations) counts.set(o.key, (counts.get(o.key) ?? 0) + 1);
    const newPending = new Map<string, Pending>();
    for (const o of observations) {
      if (counts.get(o.key)! > 1) {
        pending.delete(o.key);
        continue;
      }
      const last = pending.get(o.key);
      if (last && last.end < start) {
        for (const id of last.time) {
          timeN++;
          if (o.uses.some((u) => abilityKey(u.ability, timeBand(u.t)) === id)) timeBack++;
        }
        if (o.gearComplete) for (const gun of last.guns) {
          gunN++;
          if (o.guns.includes(gun)) gunBack++;
        }
      }
      pending.delete(o.key);
      const history = (own.get(o.key) ?? []).filter((x) => x.end < start),
        others = (league.get(o.league) ?? []).filter((x) => x.end < start && x.team !== o.team);
      const p: Pending = { end: o.end, time: [], guns: [] };
      const abilities = new Set(o.uses.map((u) => u.ability));
      for (const ability of abilities) {
        const before = history.flatMap((h) => h.uses.filter((u) => u.ability === ability));
        if (before.length < 15) continue;
        const other = others.flatMap((h) => h.uses.filter((u) => u.ability === ability));
        const now = o.uses.filter((u) => u.ability === ability);
        if (other.length >= 15 && history.filter((h) => h.uses.some((u) => u.ability === ability)).length >= 2) {
          for (let b = 0; b < 5; b++) {
            const n = before.filter((u) => timeBand(u.t) === b).length,
              usual = other.filter((u) => timeBand(u.t) === b).length / other.length;
            const blended = (n + 20 * usual) / (before.length + 20);
            if (blended >= 0.4 && blended - usual >= 0.15) timeTests.push({
              before: n / before.length,
              next: now.filter((u) => timeBand(u.t) === b).length / now.length,
              others: usual
            });
          }
        }
        for (const u of now) {
          if (u.t < 0) continue; // the same rule as the list in Boo
          const b = timeBand(u.t),
            n = before.filter((x) => timeBand(x.t) === b).length,
            nOther = other.filter((x) => timeBand(x.t) === b).length;
          if (chance(n, before.length, nOther, other.length, 5) < 0.06 && before.filter((x) => Math.abs(x.t - u.t)
            <= 10).length / before.length <= 0.06) {
            const id = abilityKey(ability, b);
            if (!p.time.includes(id)) p.time.push(id);
          }
        }
      }
      if (o.gearComplete) {
        const past = history.filter((h) => h.gearComplete).flatMap((h) => h.guns),
          otherGuns = others.filter((h) => h.gearComplete).flatMap((h) => h.guns);
        if (past.length >= 15) for (const gun of new Set(o.guns)) if (RARE_GUNS.has(gun) && chance(past.filter((g) => g
            === gun).length, past.length, otherGuns.filter((g) => g === gun).length, otherGuns.length, GUNS.length)
          < 0.06) p.guns.push(gun);
      }
      if (p.time.length || p.guns.length) newPending.set(o.key, p);
    }
    for (const o of observations) {
      add(own, o.key, o);
      add(league, o.league, o);
    }
    for (const [key, p] of newPending) pending.set(key, p);
  }
  return {
    time: {
      tests: timeTests.length,
      before: mean(timeTests.map((t) => t.before)),
      next: mean(timeTests.map((t) => t.next)),
      others: mean(timeTests.map((t) => t.others))
    }, timeSurprises: summary(timeN, timeBack), gunSurprises: summary(gunN, gunBack)
  };
}

function main() {
  const info = readCsv(join(DATA_DIR, 'meta/games.csv')) as GameInfo[];
  const read = <T>(dir: string): T[] => readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(
    readFileSync(join(dir, f), 'utf8')) as T);
  const rounds = read<SeriesResult>(join(DERIVED_DIR, 'rounds')).flatMap((f) => f.rounds),
    gear = read<GearFile>(join(DERIVED_DIR, 'gear'));
  const result = checkGear(rounds, gear, info);
  writeFileSync(join(import.meta.dirname, '../public/results/gear-check.json'), JSON.stringify(result));
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
