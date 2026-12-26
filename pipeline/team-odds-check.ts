// Do the opponent's own rounds make Boo's odds better? Everything is learned from older matches and tested on newer ones.
// `K` says how many of their rounds count as much as what all teams do. It is chosen inside the older half. Usage: npm run check:team
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASKED, CLEAR, MIN_LIKE } from '../src/live-logic.ts';
import { ask } from '../src/site-model.ts';
import { lettersOf } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { rowsOf, train, type Row } from './site-train.ts';

const input = loadPistol(), KS = [10, 20, 40, 80, 160, 1e9];
/** Moves the odds of all teams towards the sites this opponent went to. `k`: how many of their rounds weigh as much as what all teams do. */
function ownWay(p: number[], own: number[], everyone: number[], k: number): number[] {
  const n = own.reduce((a, b) => a + b, 0),
    z = p.map((v, i) => v * (own[i] + k * everyone[i]) / ((n + k) * everyone[i])),
    sum = z.reduce((a, b) => a + b, 0);
  return z.map((v) => v / sum);
}

type R = Row & { team: string; round: string };
const start = new Map<string, string>(), rounds = input.current.filter((r) => r.map in input.maps);
for (const r of rounds) if (!start.has(r.game) || r.date < start.get(r.game)!) start.set(r.game, r.date);
const all: R[] = rounds.flatMap((r) => rowsOf(r, input.maps[r.map]).map((x) => (
  { ...x, date: start.get(r.game)!, team: r.attack.team, round: `${r.game}|${r.session}|${r.round}` })));
const middle = (l: R[], part = 0.5) => {
  const days = [...new Map(l.map((r) => [r.game, r.date])).values()].sort();
  return days[Math.floor(days.length * part)];
};
type Say = { game: string; had: number; loss: number[]; named: boolean[]; right: boolean[] };

/** Learns from `past` and asks at each second of `later`: once for each K. */
function test(map: string, past: R[], later: R[]): Say[] {
  const letters = lettersOf(input.maps[map]), n = letters.length, model = train(past, { [map]: input.maps[map] })[map],
    // One plant is one round, also when it was asked at four seconds.
    plants = [...new Map(past.map((r) => [r.round, r])).values()],
    share = (l: R[]) => letters.map((_, i) => l.filter((r) => r.y === i).length),
    everyone = share(plants).map((v) => v / plants.length),
    own = new Map([...Map.groupBy(plants, (r) => r.team)].map(([t, l]) => [t, share(l)]));
  return ASKED.flatMap((t) => {
    const table = new Map<string, number[]>();
    for (const r of past.filter((x) => x.t === t)) {
      const c = table.get(r.state) ?? Array(n).fill(0);
      c[r.y]++;
      table.set(r.state, c);
    }
    return later.filter((r) => r.t === t && r.x.some((v) => v)).map((r) => {
      const c = table.get(r.state), many = c?.reduce((a, b) => a + b, 0) ?? 0, m = ask(model[t], r.x, null).p,
        p = c && many >= MIN_LIKE ? m.map((v, i) => (v + c[i] / many) / 2) : m, mine = own.get(r.team) ?? Array(n).fill(0),
        said = KS.map((k) => ownWay(p, mine, everyone, k));
      return {
        game: r.game,
        had: mine.reduce((a, b) => a + b, 0),
        loss: said.map((s) => -Math.log(Math.max(1e-4, s[r.y]))),
        named: said.map((s) => Math.max(...s) >= CLEAR),
        right: said.map((s) => s.indexOf(Math.max(...s)) === r.y)
      };
    });
  });
}
const mean = (l: number[]) => +(l.reduce((a, b) => a + b, 0) / Math.max(1, l.length)).toFixed(4),
  tune: Say[] = [], final: Say[] = [];
for (const map of Object.keys(input.maps)) {
  const here = all.filter((r) => r.map === map), cut = middle(here), old = here.filter((r) => r.date < cut),
    first = middle(old, 0.6);
  tune.push(...test(map, old.filter((r) => r.date < first), old.filter((r) => r.date >= first)));
  final.push(...test(map, old, here.filter((r) => r.date >= cut)));
}
const losses = KS.map((_, i) => mean(tune.map((s) => s.loss[i]))), best = losses.indexOf(Math.min(...losses)),
  none = KS.length - 1, say = (l: Say[], i: number) => ({
    answers: l.filter((s) => s.named[i]).length,
    right: mean(l.filter((s) => s.named[i]).map((s) => +s.right[i])),
    loss: mean(l.map((s) => s.loss[i]))
  });
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
  games = [...Map.groupBy(final, (s) => s.game).values()].map((l) => [
    l.reduce((a, s) => a + s.loss[none] - s.loss[best], 0), l.length]),
  draws = Array.from({ length: 2000 }, () => {
    let a = 0, b = 0;
    for (let i = 0; i < games.length; i++) {
      const g = games[Math.floor(rnd() * games.length)];
      a += g[0];
      b += g[1];
    }
    return a / b;
  }).sort((a, b) => a - b), known = final.filter((s) => s.had >= 15);
const out = {
  k: KS[best],
  rows: final.length,
  matches: games.length,
  everyone: say(final, none),
  own: say(final, best),
  known: { rows: known.length, everyone: say(known, none), own: say(known, best) },
  gain: [draws[50], draws[1949]].map((v) => +v.toFixed(4))
};
console.log('older half', Object.fromEntries(KS.map((k, i) => [k, losses[i]])),
  'newer half', Object.fromEntries(KS.map((k, i) => [k, mean(final.map((s) => s.loss[i]))])));
console.log(JSON.stringify(out, null, 1));
writeFileSync(join(import.meta.dirname, '../public/results/team-odds-check.json'), JSON.stringify(out));
