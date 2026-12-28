// Independent, aggregate-only recount of the published defender posts.
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapData } from './bot-data.ts';
import { letterOf, lettersOf, type LiveData, type Move } from './live.ts';
import { cellOf, turn } from './map-counts.ts';
import { DERIVED_DIR } from './paths.ts';
import { loadPistol } from './pistol-data.ts';
import type { PistolInput, PistolMap } from './pistol.ts';
import type { Tracks } from './read-routes.ts';
import type { Round } from './types.ts';

type Posts = NonNullable<Move['posts']>;
type Row = { team: string; map: string; move: Move; posts: Posts };
type Result = { posts: Posts; games: [Set<string>, Set<string>] };
const key = (r: { game: string; session: number; round: number }) => `${r.game}|${r.session}|${r.round}`;

function eligible(input: PistolInput, team: string, map: string, minimum = 4): Round[] {
  return input.current.filter((r) => r.map === map && r.defend.team === team
    && (input.lineups[team] ?? []).filter((p) => input.fives.get(`${r.game}|${team}`)?.has(p)).length >= minimum);
}

function defenders(r: Round, m: PistolMap, players: Iterable<string>, tracks: Tracks['tracks']): number[] {
  const letters = lettersOf(m), totals = letters.map(() => 0);
  for (const player of players) {
    if (r.kills.some((k) => k.victim === player && k.t >= 0 && k.t <= 20)) continue;
    const track = tracks[player] ?? [];
    let position = -1;
    for (let i = 0; i < track.length; i += 3) if (track[i] <= 20) position = i; else break;
    if (position < 0) continue;
    const cell = cellOf(turn({ x: track[position + 1], y: track[position + 2] }), m);
    const place = cell === null ? undefined : m.places[m.near[cell]];
    const site = place && letterOf(place.name, letters);
    if (site) totals[letters.indexOf(site)]++;
  }
  return totals;
}

function used(r: Round, m: PistolMap, move: Move): boolean {
  return r.casts.some((cast) => {
    if (cast.player !== move.player || cast.ability !== move.ability || (r.end !== null && cast.t > r.end)) return false;
    const cell = cellOf(turn(cast), m);
    return cell !== null && m.near[cell] === move.place;
  });
}

function recount(rounds: Round[], m: PistolMap, move: Move, positions: Map<string, number[]>): Result {
  const posts: Posts = { up: lettersOf(m).map(() => 0), down: lettersOf(m).map(() => 0), rounds: [0, 0] };
  const games: Result['games'] = [new Set(), new Set()];
  for (const r of rounds) {
    const group = used(r, m, move) ? 0 : 1;
    posts.rounds[group]++;
    games[group].add(r.game);
    const sums = group === 0 ? posts.up : posts.down;
    (positions.get(key(r)) ?? lettersOf(m).map(() => 0)).forEach((n, i) => { sums[i] += n; });
  }
  return { posts, games };
}

const equalPosts = (a: Posts, b: Posts) => (['up', 'down', 'rounds'] as const)
  .every((field) => a[field].length === b[field].length && a[field].every((n, i) => n === b[field][i]));

function routePositions(input: PistolInput, rounds: Round[]): Map<string, number[]> {
  const wanted = new Map(rounds.map((r) => [key(r), r])), positions = new Map<string, number[]>();
  const dir = join(DERIVED_DIR, 'routes');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    const routes = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Tracks[];
    for (const route of routes) {
      const r = wanted.get(key(route));
      if (!r) continue;
      const players = input.fives.get(`${r.game}|${r.defend.team}`)?.keys() ?? [];
      positions.set(key(r), defenders(r, input.maps[r.map], players, route.tracks));
    }
  }
  return positions;
}

function selfTest(): void {
  const m: PistolMap = { x0: 0, y0: 0, cell: 1, cols: 2, rows: 1, near: [0, 1],
    places: [{ name: 'A Site', kind: 'site', col: 0, row: 0 }, { name: 'B Site', kind: 'site', col: 1, row: 0 }] };
  const side = (team: string) => ({ team, name: team, loadout: 0, agents: [] });
  const round = (game: string): Round => ({ series: '', game, session: 1, round: 1, map: 'map', date: '',
    attack: side('other'), defend: side('ours'), winner: null, winType: null, plant: null, end: 30,
    casts: [], kills: [], operator: [] });
  const move: Move = { player: 'p1', agent: '', ability: 'wall', place: 0, n: 0, rounds: 0,
    t: [0, 0, 0], vs: [null, 0] };
  const players = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const a = round('a'), b = round('b'), c = round('c');
  a.casts = [{ player: 'p1', team: 'ours', agent: '', ability: 'wall', t: -1, x: 0, y: 0 }];
  b.casts = [{ ...a.casts[0], t: 31 }];
  c.casts = [{ ...a.casts[0], y: 1 }];
  a.kills = [{ victim: 'p2', victimTeam: 'ours', t: 20, killer: null, killerTeam: null, at: null, from: null }];
  const tracks = { p1: [0, 0, 0, 20, 0, 1, 21, 0, 0], p2: [0, 0, 0], p3: [21, 0, 0],
    p4: [0, 0, 0], p5: [0, 9, 9] };
  assert.deepEqual(defenders(a, m, players, tracks), [1, 1]);
  assert.deepEqual(defenders(b, m, players, tracks), [2, 1]);
  assert.deepEqual(defenders({ ...a, kills: [{ ...a.kills[0], t: 20.1 }] }, m, players, tracks), [2, 1]);
  assert.deepEqual(defenders(b, { ...m, near: [-1, 1] }, players, tracks), [0, 1]);
  assert.equal(used(a, m, move), true);
  assert.equal(used(b, m, move), false);
  assert.equal(used({ ...b, end: null }, m, move), true);
  assert.equal(used({ ...b, casts: [{ ...b.casts[0], t: 30 }] }, m, move), true);
  assert.equal(used({ ...b, casts: [{ ...b.casts[0], t: 21 }] }, m, move), true);
  assert.equal(used({ ...a, casts: [{ ...a.casts[0], player: 'p2' }] }, m, move), false);
  assert.equal(used({ ...a, casts: [{ ...a.casts[0], ability: 'other' }] }, m, move), false);
  assert.equal(used(c, m, move), false);
  const input: PistolInput = { all: [], current: [a, b, c], maps: { map: m }, teams: ['ours'],
    lineups: { ours: players }, fives: new Map([['a|ours', new Map(players.map((p) => [p, '']))],
      ['b|ours', new Map(players.slice(0, 4).map((p) => [p, '']))],
      ['c|ours', new Map(players.slice(0, 3).map((p) => [p, '']))]]), numbers: new Map() };
  const rounds = eligible(input, 'ours', 'map');
  assert.equal(rounds.length, 2);
  assert.equal(eligible(input, 'ours', 'map', 3).length, 3);
  const positions = new Map([[key(a), defenders(a, m, players, tracks)], [key(b), defenders(b, m, players, tracks)]]);
  assert.deepEqual(recount(rounds, m, move, positions).posts, { up: [1, 1], down: [2, 1], rounds: [1, 1] });
  assert.deepEqual(recount([{ ...a, casts: [a.casts[0], a.casts[0]] }], m, move, positions).posts,
    { up: [1, 1], down: [0, 0], rounds: [1, 0] });
  assert.deepEqual(recount(rounds, m, move, new Map()).posts, { up: [0, 0], down: [0, 0], rounds: [1, 1] });
  assert(equalPosts({ up: [1], down: [2], rounds: [3, 4] }, { rounds: [3, 4], down: [2], up: [1] }));
  assert(!equalPosts({ up: [1], down: [2], rounds: [3, 4] }, { up: [1], down: [3], rounds: [3, 4] }));
  console.log('Self-test passed.');
}

function main(): void {
  const published = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/live.json'), 'utf8')) as LiveData;
  const rows: Row[] = [];
  for (const [id, moves] of Object.entries(published.moves)) {
    const [team, map, side] = id.split('|');
    for (const move of moves) if (move.posts) {
      if (side !== 'defend') throw new Error('Unexpected side');
      rows.push({ team, map, move, posts: move.posts });
    }
  }
  if (!rows.length) throw new Error('No published posts');
  const input = loadPistol(), groups = new Map<string, Round[]>(), exportGroups = new Map<string, Round[]>();
  for (const row of rows) {
    const id = `${row.team}|${row.map}`;
    if (!input.maps[row.map]) throw new Error('Missing map');
    if (!groups.has(id)) {
      groups.set(id, eligible(input, row.team, row.map));
      exportGroups.set(id, eligible(input, row.team, row.map, 3));
    }
  }
  const rounds = [...groups.values()].flat(), positions = routePositions(input, [...exportGroups.values()].flat());
  const missing = rounds.filter((r) => !positions.has(key(r))).length;
  console.log(`Eligible rounds: ${rounds.length}; rounds without routes: ${missing}`);
  let matches = 0;
  for (const row of rows) {
    const group = groups.get(`${row.team}|${row.map}`)!, m = input.maps[row.map];
    const exportGroup = exportGroups.get(`${row.team}|${row.map}`)!;
    const result = recount(group, m, row.move, positions);
    const equal = equalPosts(result.posts, row.posts);
    if (equal) matches++;
    const included = new Set(group.map(key)), excluded = exportGroup.filter((r) => !included.has(key(r)));
    const safe = result.posts.rounds.every((n, i) => n >= 5 && result.games[i].size >= 2)
      && (!excluded.length || new Set(excluded.map((r) => r.game)).size >= 2);
    const totals = !group.length ? 'no eligible rounds' : safe ? JSON.stringify(result.posts)
      : 'totals suppressed (small or single-match group)';
    const name = mapData.teams[row.team] ?? row.team;
    const diagnostic = equal ? '' : ` | three-player filter: ${equalPosts(
      recount(exportGroup, m, row.move, positions).posts, row.posts
    ) ? 'equal' : 'not equal'}`;
    console.log(`${name} | ${row.map} | ${row.move.ability} | ${m.places[row.move.place]?.name ?? 'unknown place'}: `
      + `${totals} | ${equal ? 'equal' : 'not equal'}${diagnostic}`);
  }
  console.log(`${matches} of ${rows.length} rows match`);
  if (matches !== rows.length || missing) process.exitCode = 1;
}

if (process.argv.includes('--self-test')) selfTest();
else try {
  main();
} catch {
  console.error('Recount could not complete. Check the published results, data paths and private extracts.');
  process.exitCode = 1;
}