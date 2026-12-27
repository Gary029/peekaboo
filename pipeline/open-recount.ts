// Independent aggregate-only check of the published open-site counts.
import { strict as assert } from 'node:assert';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellOf, turn } from './map-counts.ts';
import { DERIVED_DIR } from './paths.ts';
import { loadPistol } from './pistol-data.ts';
import type { PistolInput, PistolMap } from './pistol.ts';
import type { Tracks } from './read-routes.ts';
import type { Round } from './types.ts';

type OpenRow = { rounds: number; sites: Record<string, [number, number | null]> };
type Observation = { open: boolean[]; missingPositions: number; outside: number; noSite: number };
type Total = { rounds: number; open: number[] };

const key = (r: { game: string; session: number; round: number }) => `${r.game}|${r.session}|${r.round}`;
const siteLetters = (m: PistolMap) => m.places.filter((p) => p.kind === 'site').map((p) => p.name[0]).sort();
const empty = (size: number): Total => ({ rounds: 0, open: Array<number>(size).fill(0) });
const add = (total: Total, open: boolean[]) => {
  total.rounds++;
  open.forEach((value, i) => { if (value) total.open[i]++; });
};

// Only the latest position at or before 20 seconds is used. Missing positions do not count for a site.
function observe(r: Round, m: PistolMap, players: Iterable<string>, tracks: Tracks['tracks']): Observation {
  const letters = siteLetters(m), defenders = letters.map(() => 0);
  let missingPositions = 0, outside = 0, noSite = 0;
  for (const player of players) {
    if (r.kills.some((k) => k.victim === player && k.t >= 0 && k.t <= 20)) continue;
    const track = tracks[player] ?? [];
    let position = -1;
    for (let i = 0; i < track.length && track[i] <= 20; i += 3) position = i;
    if (position < 0) {
      missingPositions++;
      continue;
    }
    const cell = cellOf(turn({ x: track[position + 1], y: track[position + 2] }), m);
    if (cell === null) {
      outside++;
      continue;
    }
    const place = m.places[m.near[cell]]?.name;
    const site = letters.findIndex((letter) => place?.startsWith(`${letter} `));
    if (site >= 0) defenders[site]++; else noSite++;
  }
  return { open: defenders.map((n) => n <= 1), missingPositions, outside, noSite };
}

function recount(input: PistolInput, routeFiles: Iterable<Tracks[]>): {
  rows: Record<string, OpenRow>;
  diagnostics: Record<string, number>;
} {
  const eligible = input.current.filter((r) => input.maps[r.map] && (r.end === null || r.end > 25));
  const wanted = new Map(eligible.map((r) => [key(r), r]));
  const observations = new Map<string, Observation>();
  for (const routes of routeFiles) for (const route of routes) {
    const id = key(route), r = wanted.get(id);
    if (!r) continue;
    const players = input.fives.get(`${r.game}|${r.defend.team}`)?.keys() ?? [];
    observations.set(id, observe(r, input.maps[r.map], players, route.tracks));
  }

  const all = new Map<string, Total>(), byTeam = new Map<string, Total>(), selected = new Map<string, Total>();
  const diagnostics = { eligibleRounds: eligible.length, unknownEnds: 0, missingRoutes: 0,
    missingLineups: 0, livingPlayersWithoutPositions: 0, livingPlayersOutsideGrid: 0, livingPlayersWithoutSite: 0 };
  for (const r of eligible) {
    const m = input.maps[r.map], team = r.defend.team, teamMap = `${team}|${r.map}`;
    const players = input.fives.get(`${r.game}|${team}`);
    if (r.end === null) diagnostics.unknownEnds++;
    if (!players || players.size === 0) diagnostics.missingLineups++;
    let observation = observations.get(key(r));
    if (!observation) {
      diagnostics.missingRoutes++;
      observation = observe(r, m, players?.keys() ?? [], {});
    }
    diagnostics.livingPlayersWithoutPositions += observation.missingPositions;
    diagnostics.livingPlayersOutsideGrid += observation.outside;
    diagnostics.livingPlayersWithoutSite += observation.noSite;
    const size = siteLetters(m).length;
    if (!all.has(r.map)) all.set(r.map, empty(size));
    if (!byTeam.has(teamMap)) byTeam.set(teamMap, empty(size));
    add(all.get(r.map)!, observation.open);
    add(byTeam.get(teamMap)!, observation.open);
    if ((input.lineups[team] ?? []).filter((p) => players?.has(p)).length >= 4) {
      if (!selected.has(teamMap)) selected.set(teamMap, empty(size));
      add(selected.get(teamMap)!, observation.open);
    }
  }

  const rows: Record<string, OpenRow> = {};
  for (const [map, m] of Object.entries(input.maps)) for (const team of input.teams) {
    const id = `${team}|${map}`, mine = selected.get(id);
    if (!mine || mine.rounds < 20) continue;
    const mapTotal = all.get(map)!, ownTotal = byTeam.get(id)!;
    const others = mapTotal.rounds - ownTotal.rounds, sites: OpenRow['sites'] = {};
    siteLetters(m).forEach((letter, i) => {
      const count = mine.open[i];
      if (count < 5 || mine.rounds - count < 5) return;
      const share = others ? Number(((mapTotal.open[i] - ownTotal.open[i]) / others).toFixed(3)) : null;
      sites[`${letter} Site`] = [count, share];
    });
    rows[id] = { rounds: mine.rounds, sites };
  }
  return { rows, diagnostics };
}

function compare(published: Record<string, OpenRow>, actual: Record<string, OpenRow>, log = console.log): number {
  let matched = 0, different = 0;
  for (const id of Object.keys(published).sort()) {
    const a = published[id], b = actual[id];
    if (!b) {
      log(`${id}: published row is missing from recount`);
      different++;
      continue;
    }
    let differs = false;
    if (a.rounds !== b.rounds) {
      log(`${id}: rounds published=${a.rounds}, recount=${b.rounds}`);
      differs = true;
    }
    for (const site of [...new Set([...Object.keys(a.sites), ...Object.keys(b.sites)])].sort()) {
      const x = a.sites[site], y = b.sites[site];
      if (JSON.stringify(x) === JSON.stringify(y)) continue;
      log(`${id}, ${site}: published=${x ? JSON.stringify(x) : 'suppressed'}, `
        + `recount=${y ? JSON.stringify(y) : 'suppressed'}`);
      differs = true;
    }
    if (differs) different++; else matched++;
  }
  const extra = Object.keys(actual).filter((id) => !Object.hasOwn(published, id)).sort();
  for (const id of extra) log(`${id}: recount row is missing from publication`);
  log(`Published rows: ${Object.keys(published).length}; matched: ${matched}; different: ${different}; `
    + `extra recount rows: ${extra.length}`);
  return different + extra.length;
}

function* readRoutes(dir: string): Iterable<Tracks[]> {
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    yield JSON.parse(readFileSync(join(dir, file), 'utf8')) as Tracks[];
  }
}

function selfTest(): void {
  const map: PistolMap = { x0: 0, y0: 0, cell: 1, cols: 2, rows: 1, near: [0, 1],
    places: [{ name: 'A Site', kind: 'site', col: 0, row: 0 }, { name: 'B Site', kind: 'site', col: 1, row: 0 }] };
  const side = (team: string) => ({ team, name: team, loadout: 0, agents: [] });
  const round = (n: number, team: string): Round => ({ series: '', game: team, session: 1, round: n, map: 'map',
    date: '', attack: side('attackers'), defend: side(team), winner: null, winType: null, plant: null, end: 30,
    kills: [], casts: [], operator: [] });
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'], tracks = Object.fromEntries(players.map((p) => [p, [20, 0, 0]]));
  const dead = round(1, 'ours');
  dead.kills = players.slice(1).map((victim) => ({ t: 20, killer: null, killerTeam: null, victim,
    victimTeam: 'ours', at: null, from: null }));
  assert.deepEqual(observe(dead, map, players, tracks).open, [true, true]);
  assert.deepEqual(observe(round(1, 'ours'), map, players, tracks).open, [false, true]);
  const late = { ...tracks, p1: [0, 0, 0, 20, 0, 1], p2: [0, 0, 0, 20, 0, 1], p3: [0, 0, 0, 21, 0, 1] };
  assert.deepEqual(observe(round(1, 'ours'), map, ['p1', 'p2', 'p3'], late).open, [true, false]);
  const after = { ...dead, kills: dead.kills.map((k) => ({ ...k, t: 20.1 })) };
  assert.deepEqual(observe(after, map, players, tracks).open, [false, true]);
  const ours = Array.from({ length: 20 }, (_, i) => round(i, 'ours'));
  const other = Array.from({ length: 10 }, (_, i) => round(i, 'other'));
  const early = { ...round(30, 'ours'), end: 25 }, planted = { ...ours[0], plant: { t: 10, x: 0, y: 0 } };
  ours[0] = planted;
  const input: PistolInput = { all: [], current: [...ours, ...other, early], maps: { map }, teams: ['ours', 'other'],
    lineups: { ours: players, other: ['different'] }, fives: new Map([['ours|ours', new Map(players.map((p) => [p, '']))],
      ['other|other', new Map(players.map((p) => [p, '']))]]), numbers: new Map() };
  const routes = [...ours, ...other].map((r, i) => ({ game: r.game, session: r.session, round: r.round,
    tracks: i < 10 || i >= 25 ? {} : tracks }));
  const result = recount(input, [routes]);
  assert.deepEqual(result.rows, { 'ours|map': { rounds: 20, sites: { 'A Site': [10, 0.5] } } });
  assert.equal(result.diagnostics.eligibleRounds, 30);
  assert.equal(result.diagnostics.missingRoutes, 0);
  assert.deepEqual(recount({ ...input, lineups: { ...input.lineups, ours: players.slice(0, 3) } }, [routes]).rows, {});
  const limited = routes.map((route, i) => ({ ...route, tracks: i < 4 ? {} : tracks }));
  assert.deepEqual(recount(input, [limited]).rows['ours|map'].sites, {});
  limited[4].tracks = {};
  assert.equal(recount(input, [limited]).rows['ours|map'].sites['A Site'][0], 5);
  const alone = recount({ ...input, current: ours }, [routes]);
  assert.deepEqual(alone.rows['ours|map'].sites['A Site'], [10, null]);
  const missing = recount(input, [[]]);
  assert.equal(missing.diagnostics.missingRoutes, 30);
  assert.deepEqual(missing.rows['ours|map'].sites, {});
  const messages: string[] = [], log = (message: string) => messages.push(message);
  assert.equal(compare(result.rows, result.rows, log), 0);
  assert.equal(compare(result.rows, missing.rows, log), 1);
  assert.equal(compare(result.rows, {}, log), 1);
  assert.equal(compare({}, result.rows, log), 1);
  assert(messages.some((message) => message.includes('suppressed')));
  assert(messages.some((message) => message.includes('missing from recount')));
  assert(messages.some((message) => message.includes('missing from publication')));
  console.log('Self-test passed.');
}

function main(): void {
  const published = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/live.json'), 'utf8')).open;
  if (!published || typeof published !== 'object' || Array.isArray(published)) throw new Error('Missing open rows');
  const dir = join(DERIVED_DIR, 'routes');
  if (!existsSync(dir)) throw new Error('Missing routes');
  const { rows, diagnostics } = recount(loadPistol(), readRoutes(dir));
  console.log('Aggregate input diagnostics:', JSON.stringify(diagnostics));
  if (compare(published as Record<string, OpenRow>, rows)) process.exitCode = 1;
}

if (process.argv.includes('--self-test')) selfTest();
else try {
  main();
} catch {
  console.error('Recount could not complete. Check the published results, data paths and private extracts.');
  process.exitCode = 1;
}