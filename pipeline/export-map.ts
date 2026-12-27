// Writes two files for the map view (Cloud9 GC and every team it met in 2026):
//   public/results/map.json  totals only, safe to publish
//   <derived>/evidence.json  the rounds behind every total. This is match data under the licence, so it stays outside the
//                            repository; only the local dev server can show it.
// Usage: npm run export:map
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import {
  addRound,
  emptyCounts,
  forMap,
  lineups,
  makeGrid,
  MAPS,
  mapVersion,
  nameCells,
  OP_BANDS,
  outline,
  publishableMap,
  summarise,
  turn,
  type Grid,
  type Uses
} from './map-counts.ts';
import { startDays } from './look-back.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import type { Point, Round, SeriesResult } from './types.ts';

const CLOUD9_GC = '3429', CELL = 400, OUTLINE_MIN = 25, MIN_ROUNDS = 15;
const VERSIONS = MAPS.flatMap((map) => {
  const name = map[0].toUpperCase() + map.slice(1);
  return map === 'lotus'
    ? [
      { id: map, map, name, label: `${name} (now)` },
      { id: 'lotus-before-12.05', map, name: 'old Lotus', label: 'Lotus (before patch 12.05)' }
    ]
    : [{ id: map, map, name, label: name }];
});
const OUT = join(import.meta.dirname, '../public/results/map.json'), EVIDENCE = join(DERIVED_DIR, 'evidence.json');

const games = readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid === 'True');
const valid = new Set(games.map((g) => `${g.game_id}|${g.session}`)), info = new Map(games.map((g) => [g.game_id, g]));
const dir = join(DERIVED_DIR, 'rounds');
const all: Round[] = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => valid.has(`${r.game}|${r.session}`) && (r.map !== 'pearl' || publishableMap(
  mapVersion(r.map, info.get(r.game)!.patch)))));

const teams = new Set([CLOUD9_GC]), names = new Map<string, string>();
for (const r of all) {
  for (const s of [r.attack, r.defend]) names.set(s.team, s.name);
  if (r.date >= '2026' && (r.attack.team === CLOUD9_GC || r.defend.team
    === CLOUD9_GC)) teams.add(r.attack.team).add(r.defend.team);
}

type Span = { from: string; to: string; patches: string[] };
const everyone = new Set(all.flatMap((r) => [r.attack.team, r.defend.team])), leagueCounts = emptyCounts();
const counts = emptyCounts(),
  spans: Record<string, Span> = {},
  near: Record<string, number[]> = {},
  seen = new Map<string, Round>(),
  took = new Map<string, Set<string>>();
const maps: Record<string, Grid & {
  name: string;
  label: string;
  outline: number[];
  places: { name: string; kind: string; col: number; row: number }[];
  near: number[];
  next: number[]
}> = {};
const byPatch = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
for (const map of MAPS) {
  const rounds = all.filter((r) => r.map === map).map((r) => forMap(
    r,
    info.get(r.game)!.patch
  )).filter((r) => publishableMap(r.map));
  const points: Point[] = rounds.flatMap((r) => [
    ...r.kills.flatMap((k) => [k.at, k.from].filter((p) => p !== null)),
    ...r.casts
  ]);
  const g = makeGrid(points, CELL), played = lineups(rounds), places = PLACES[map].map(turn);
  for (const v of VERSIONS.filter((x) => x.map === map)) {
    const floor = outline(rounds.filter((r) => r.map === v.id), g, OUTLINE_MIN), named = nameCells(g, floor, places);
    near[v.id] = named.near;
    maps[v.id] = {
      ...g, name: v.name, label: v.label, outline: floor, ...named,
      places: places.map((p) => ({
        name: p.name,
        kind: p.kind,
        col: +((p.x - g.x0) / CELL).toFixed(1),
        row: +(g.rows - (p.y - g.y0) / CELL).toFixed(1)
      }))
    };
  }
  for (const r of rounds) {
    addRound(counts, r, g, teams, played);
    addRound(leagueCounts, r, g, everyone, played);
    seen.set(`${r.game}|${r.round}`, r);
    for (const side of ['attack', 'defend'] as const) if (teams.has(r[side].team)) {
      for (const [p, agent] of played.get(`${r.game}|${r[side].team}`) ?? []) {
        const key = `${r[side].team}|${r.map}|${side}|${p}|${agent}`;
        if (!took.has(key)) took.set(key, new Set());
        took.get(key)!.add(`${r.game}|${r.round}`);
      }
    }
    for (const s of [r.attack, r.defend]) if (teams.has(s.team)) {
      const day = startDays(all).get(r.game)!,
        patch = info.get(r.game)!.patch,
        d = (spans[`${s.team}|${r.map}`] ??= { from: day, to: day, patches: [] });
      if (day < d.from) d.from = day;
      if (day > d.to) d.to = day;
      if (!d.patches.includes(patch)) d.patches = [...d.patches, patch].sort(byPatch);
    }
  }
}

const playerNames = new Map(readCsv(join(DATA_DIR, 'meta/rosters.csv')).filter((r) => r.title
  === 'val').map((r) => [r.player_id, r.player_name]));
const split = (k: string) => k.split('|');
const players = new Set([...counts.playerRounds.keys()].map((k) => split(k)[3]));
const totals = (m: typeof counts.rounds) => Object.fromEntries([...m].map(([k, v]) => [k, [v.rounds, v.games.size]]));
/** [team, map, side, player, agent, ability or band, [cell, rounds, games, ...], [place, rounds, games, ...], [rounds, games]] */
const rows = (uses: Uses) => [...uses].map(([k, cells]) => {
  const s = summarise(cells, near[split(k)[1]]);
  return [...split(k), s.cells, s.places, s.total];
});
const started = startDays(all), latest = [...all].sort((a, b) => b.date.localeCompare(a.date));
const lineup = Object.fromEntries([...teams].map((t) => {
  const game = latest.find((r) => r.attack.team === t || r.defend.team === t)!.game;
  return [t, [...lineups(all.filter((r) => r.game === game)).get(`${game}|${t}`)!.keys()]];
}));
// Every team added together, so a card can say how often other players of the agent do the same.
const league: Record<string, { rounds: number; places: number[] }> = {},
  leaguePlaces = new Map<string, Map<number, number>>();
for (const [k, cells] of leagueCounts.abilities) {
  const [, map, side, , agent, ability] = split(k),
    key = `${map}|${side}|${agent}|${ability}`,
    flat = summarise(cells, near[map]).places;
  let sums = leaguePlaces.get(key);
  if (!sums) leaguePlaces.set(key, (sums = new Map()));
  for (let i = 0; i < flat.length; i += 3) sums.set(flat[i], (sums.get(flat[i]) ?? 0) + flat[i + 1]);
}
for (const [key, sums] of leaguePlaces) {
  const [map, side, agent] = split(key);
  let rounds = 0;
  for (const [k, v] of leagueCounts.agentRounds) {
    const p = split(k);
    if (p[1] === map && p[2] === side && p[3] === agent) rounds += v.rounds;
  }
  league[key] = { rounds, places: [...sums].sort((a, b) => a[0] - b[0]).flat() };
}
const result = {
  note: 'Totals only. Each ability counts once per cell per player per round; an Operator once per player per time band per round. Player and agent "*" is the whole team.',
  minRounds: MIN_ROUNDS, bands: OP_BANDS, placed: [...PLACED], maps,
  teams: Object.fromEntries([...teams].map((t) => [t, names.get(t) ?? t])), spans, lineup, league,
  players: Object.fromEntries([...players].sort().map((p) => [p, playerNames.get(p) ?? p])),
  rounds: totals(counts.rounds), agentRounds: totals(counts.agentRounds), playerRounds: totals(counts.playerRounds),
  abilities: rows(counts.abilities), operator: rows(counts.operator),
};
const text = JSON.stringify(result);
if (text.length > 1_000_000) throw new Error(`map.json would be ${text.length} bytes, over 1 MB`);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, text);

// Evidence: rounds are numbered once, and each count points to them as [round index, seconds].
const index = new Map<string, number>(), list: unknown[] = [];
const id = (game: string, round: number) => {
  const key = `${game}|${round}`;
  let i = index.get(key);
  if (i === undefined) {
    const r = seen.get(key)!, g = info.get(game)!;
    index.set(key, (i = list.length));
    list.push({
      game,
      date: started.get(game)!,
      number: Number(g.game_number),
      patch: g.patch,
      round,
      attack: r.attack.name,
      defend: r.defend.name,
      plant: r.plant ? Math.round(r.plant.t) : null,
      winner: r.winner === r.attack.team ? r.attack.name : r.winner === r.defend.team ? r.defend.name : null
    });
  }
  return i;
};
const refs = (uses: Uses) => Object.fromEntries([...uses].map(([k, cells]) => [
  k,
  Object.fromEntries([...cells].map(([c, rs]) => [c, rs.map((r) => [id(r.game, r.round), Math.round(r.t)])]))
]));
// Every round the player had that agent, so a list can also show where the habit did not come.
const played = Object.fromEntries([...took].map(([k, rs]) => [k, [...rs].map((x) => id(...(([g, n]) => [g, Number(n)] as [string, number])(x.split('|'))))]));
const evidence = JSON.stringify({ played, abilities: refs(counts.abilities), operator: refs(counts.operator), rounds: list });
writeFileSync(EVIDENCE, evidence);

const kb = (s: string) => `${(s.length / 1024).toFixed(0)} KB`;
console.log(`Wrote ${OUT}: ${kb(text)}, ${teams.size} teams, ${result.abilities.length} ability rows, ${result.operator.length} Operator rows`);
console.log(`Wrote ${EVIDENCE}: ${kb(evidence)}, ${list.length} rounds (private, never commit)`);
console.table([...teams].map((t) => ({
  team: names.get(t), ...Object.fromEntries(VERSIONS.flatMap((v) => [
    'attack',
    'defend'
  ].map((s) => [`${v.id} ${s}`, counts.rounds.get(`${t}|${v.id}|${s}`)?.rounds ?? 0])))
})));
for (const v of
  VERSIONS) console.log(`${v.id}: ${maps[v.id].cols} x ${maps[v.id].rows} cells, ${maps[v.id].outline.length} in the outline, ${maps[v.id].outline.filter(
  (c) => maps[v.id].next[c] >= 0).length} between two names`);
