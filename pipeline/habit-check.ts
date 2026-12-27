// Do the habits on Eka's cards come back? Finds habits from earlier matches with the app's own rule, then counts them in
// that player's next match on the same map, side and agent, for every team. Usage: npm run check:habits
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import {
  addRound,
  emptyCounts,
  forMap,
  lineups,
  makeGrid,
  MAPS,
  nameCells,
  outline,
  publishableMap,
  summarise,
  turn
} from './map-counts.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import { lastMatch, MIN_LAST } from '../src/last-match.ts';
import { blended, DEFENCE_ONLY, isHabit, ownSpawn } from '../src/cards.ts';
import type { Round, SeriesResult } from './types.ts';

const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
  === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
const dir = join(DERIVED_DIR, 'rounds');
const all = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => MAPS.includes(r.map) && info.has(`${r.game}|${r.session}`)));

type Sum = { rounds: number; games: number; places: Map<number, [number, number]> };
const get = (m: Map<string, Sum>, k: string) => {
  let s = m.get(k);
  if (!s) m.set(k, (s = { rounds: 0, games: 0, places: new Map() }));
  return s;
};
const add = (s: Sum, rounds: number, places: Map<number, number>) => {
  s.rounds += rounds;
  s.games++;
  for (const [p, n] of places) {
    const v = s.places.get(p) ?? [0, 0];
    s.places.set(p, [v[0] + n, v[1] + 1]);
  }
};
/** `last`: was it there in the match before this one? Null when that match had under five rounds of it. */
type Test = {
  game: string;
  /** A team from Game Changers events. */ gc: boolean;
  last: boolean | null;
  before: number;
  forecast: number;
  usual: number;
  n: number;
  rounds: number;
  placed: boolean
};
const gcTeams = new Set(readCsv(join(DATA_DIR, 'meta/teams.csv')).filter((t) => t.title === 'val' && t.events.includes('Game Changers')).map((t) => t.team_id));
const tests: Test[] = [];
for (const map of MAPS) {
  const rounds = all.filter((r) => r.map === map).map((r) => forMap(
    r,
    info.get(`${r.game}|${r.session}`)!.patch
  )).filter((r) => publishableMap(r.map));
  const g = makeGrid(rounds.flatMap((r) => [
    ...r.kills.flatMap((k) => [k.at, k.from].filter((p) => p !== null)),
    ...r.casts
  ]), 400), played = lineups(rounds);
  for (const [, rs] of Map.groupBy(rounds, (r) => r.map)) {
    const near = nameCells(g, outline(rs, g, 25), PLACES[map].map(turn)).near;
    const newest = new Map<string, { rounds: number; places: Map<number, number> }>();
    const own = new Map<string, Sum>(), league = new Map<string, Sum>(), byTeam = new Map<string, Sum>();
    const games = [...Map.groupBy(rs, (r) => r.game).values()].sort((a, b) => a[0].date.localeCompare(b[0].date));
    for (const game of games) {
      const c = emptyCounts(), teams = new Set(game.flatMap((r: Round) => [r.attack.team, r.defend.team]));
      for (const r of game) addRound(c, r, g, teams, played);
      const found = [...c.playerRounds].filter(([k]) => k.split('|').length === 5).flatMap(([k, p]) => {
        const [t, m, side, , agent] = k.split('|');
        const abilities = new Set([...PLACED, ...(side === 'defend' ? DEFENCE_ONLY : [])]);
        // Known abilities of this agent, so a match where the player never used one still counts as a miss.
        return [...abilities].filter((a) => league.has(`${m}|${side}|${agent}|${a}`)
          || c.abilities.has(`${k}|${a}`)).map((a) => {
          const flat = summarise(c.abilities.get(`${k}|${a}`) ?? new Map(), near).places,
            places = new Map<number, number>();
          for (let i = 0; i < flat.length; i += 3) places.set(flat[i], flat[i + 1]);
          return {
            mine: `${k}|${a}`,
            everyone: `${m}|${side}|${agent}|${a}`,
            team: `${t}|${m}|${side}|${agent}|${a}`,
            rounds: p.rounds,
            places,
            placed: PLACED.has(a),
            side
          };
        });
      });
      for (const f of found) {
        const s = own.get(f.mine), l = league.get(f.everyone), t = byTeam.get(f.team);
        if (!s || !l) continue;
        const others = l.rounds - (t?.rounds ?? 0);
        if (others < 15) continue;
        for (const [p, [n, seen]] of s.places) {
          if (ownSpawn(f.side, PLACES[map][p].name)) continue;
          const usual = ((l.places.get(p)?.[0] ?? 0) - (t?.places.get(p)?.[0] ?? 0)) / others;
          const l1 = newest.get(f.mine);
          if (isHabit(n, s.rounds, seen, usual)) tests.push({
            game: game[0].game,
            gc: gcTeams.has(f.mine.split('|')[0]),
            last: l1 ? lastMatch('', l1.places.get(p) ?? 0, l1.rounds, n / s.rounds, usual).back : null,
            before: n / s.rounds,
            forecast: blended(n, s.rounds, usual),
            usual,
            n: f.places.get(p) ?? 0,
            rounds: f.rounds,
            placed: f.placed
          });
        }
      }
      for (const f of found) if (f.rounds >= MIN_LAST) newest.set(f.mine, f);
      for (const f of found) for (const s of [get(own, f.mine), get(league, f.everyone), get(byTeam, f.team)]) add(
        s,
        f.rounds,
        f.places
      );
    }
  }
}
const report = (name: string, ts: Test[]) => {
  const mean = (f: (t: Test) => number) => ts.reduce((s, t) => s + f(t), 0) / ts.length,
    pc = (v: number) => `${(100 * v).toFixed(0)}%`;
  const now = (t: Test) => t.n / t.rounds;
  return {
    group: name,
    tests: ts.length,
    'seen before': pc(mean((t) => t.before)),
    'next match': pc(mean(now)),
    'our forecast': pc(mean((t) => t.forecast)),
    'other teams': pc(mean((t) => t.usual)),
    'above other teams': pc(mean((t) => Number(now(t) > t.usual))),
    'miss (forecast)': pc(mean((t) => Math.abs(now(t) - t.forecast))),
    'miss (other teams)': pc(mean((t) => Math.abs(now(t) - t.usual)))
  };
};
const table = [
  report('all habits', tests),
  report('Game Changers teams', tests.filter((t) => t.gc)),
  report('placed', tests.filter((t) => t.placed)),
  report('smokes and recon', tests.filter((t) => !t.placed)),
  report('in the last match', tests.filter((t) => t.last === true)),
  report('not in the last match', tests.filter((t) => t.last === false))
];
console.table(table);
/** 95% ranges. Habits of one match are not independent, so whole matches are drawn again, 2,000 times, with a fixed seed. */
const ranges = (ts: Test[]) => {
  let seed = 1;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  const sums = [...Map.groupBy(ts, (t) => t.game).values()].map((g) => [g.length, g.reduce((s, t) => s + t.n / t.rounds, 0), g.reduce((s, t) => s + t.usual, 0)]),
    draws = Array.from({ length: 2000 }, () => {
      const v = [0, 0, 0];
      for (let i = 0; i < sums.length; i++) sums[Math.floor(random() * sums.length)].forEach((x, k) => { v[k] += x; });
      return [v[1] / v[0], (v[1] - v[2]) / v[0]];
    }),
    range = (k: number) => { const l = draws.map((d) => d[k]).sort((a, b) => a - b); return [+l[49].toFixed(3), +l[1949].toFixed(3)]; };
  return { matches: sums.length, next: range(0), above: range(1) };
};
const gc = tests.filter((t) => t.gc), avg = (ts: Test[], f: (t: Test) => number) => +(ts.reduce((s, t) => s + f(t), 0) / ts.length).toFixed(3);
const range = ranges(tests), changers = { tests: gc.length, before: avg(gc, (t) => t.before), next: avg(gc, (t) => t.n / t.rounds), others: avg(gc, (t) => t.usual), range: ranges(gc) };
console.log('95% ranges', range, 'Game Changers', changers);
const mean = (f: (t: Test) => number) => +(tests.reduce((s, t) => s + f(t), 0) / tests.length).toFixed(3);
// For the chart: how many habits fall in each 10% step before and in the next match. Totals only, no players or matches.
const step = (v: number) => Math.min(9, Math.floor(v * 10)),
  spread = [
    ...Map.groupBy(
      tests,
      (t) => `${step(t.before)}|${step(t.n / t.rounds)}`
    )
  ].map(([k, v]) => [...k.split('|').map(Number), v.length]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
writeFileSync(
  join(import.meta.dirname, '../public/results/habit-check.json'),
  JSON.stringify({
    tests: tests.length,
    before: mean((t) => t.before),
    next: mean((t) => t.n / t.rounds),
    others: mean((t) => t.usual),
    range,
    changers,
    spread
  })
);
