import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addRound,
  ALL,
  baseMap,
  cellOf,
  emptyCounts,
  forMap,
  lineups,
  makeGrid,
  mapVersion,
  nameCells,
  opBand,
  outline,
  publishableMap,
  summarise,
  type Grid,
  type Ref
} from './map-counts.ts';
import type { Cast, OpSample, Round } from './types.ts';

// Made-up rounds: no GRID data is used here.
const g: Grid = { x0: 0, y0: 0, cell: 100, cols: 4, rows: 3 };
const cast = (
  t: number,
  player: string,
  ability: string,
  x: number,
  y: number,
  team = 'A',
  agent = `ag-${player}`
): Cast => ({ t, team, player, agent, ability, x, y });
const op = (t: number, player: string, x: number, y: number, team = 'A'): OpSample => ({
  t,
  team,
  player,
  agent: `ag-${player}`,
  x,
  y
});
const round = (n: number, casts: Cast[] = [], operator: OpSample[] = []): Round => ({
  series: 's',
  session: 1,
  game: 'g',
  map: 'testmap',
  date: '2030-01-01',
  round: n,
  attack: { team: 'A', name: 'Alpha', loadout: 0, agents: ['ag-a1', 'ag-a2'] },
  defend: { team: 'B', name: 'Beta', loadout: 0, agents: ['ag-b1'] },
  winner: 'A',
  winType: null,
  plant: null,
  end: 90,
  kills: [],
  casts,
  operator,
});
const add = (c: ReturnType<typeof emptyCounts>, r: Round, teams: Set<string>) => addRound(c, r, g, teams, lineups([r]));
const cells = (m: Map<number, Ref[]> | undefined) => [...m ?? []].sort((a, b) => a[0] - b[0]).flatMap(([c, refs]) => [
  c,
  refs.length
]);
const near = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1]; // left half is place 0, right half is place 1

test('cells run from the top-left, with high y at the top, and points outside are dropped', () => {
  assert.equal(cellOf({ x: 5, y: 295 }, g), 0);
  assert.equal(cellOf({ x: 395, y: 5 }, g), 11);
  assert.equal(cellOf({ x: 150, y: 150 }, g), 5);
  assert.equal(cellOf({ x: -1, y: 5 }, g), null);
  assert.equal(cellOf({ x: 5, y: 300 }, g), null);
});

test('an ability counts once per cell per round, and once per round in the total', () => {
  const c = emptyCounts();
  add(
    c,
    round(
      1,
      [cast(-10, 'a1', 'trap', 50, 50), cast(5, 'a1', 'trap', 350, 250), cast(6, 'a2', 'trap', 350, 250, 'A', 'ag-a2')]
    ),
    new Set(['A'])
  );
  add(c, round(2, [cast(3, 'a1', 'trap', 50, 50), cast(4, 'a1', 'smoke', 50, 50)]), new Set(['A']));
  assert.deepEqual(cells(c.abilities.get('A|testmap|attack|a1|ag-a1|trap')), [3, 1, 8, 2]);
  assert.deepEqual(summarise(c.abilities.get('A|testmap|attack|a1|ag-a1|trap')!, near).total, [2, 1]);
  assert.deepEqual(cells(c.abilities.get('A|testmap|attack|a2|ag-a2|trap')), [3, 1]);
  assert.deepEqual(cells(c.abilities.get('A|testmap|attack|a1|ag-a1|smoke')), [8, 1]);
  assert.equal(c.rounds.get('A|testmap|attack')?.rounds, 2);
});

test('only wanted teams are counted, each on its own side', () => {
  const c = emptyCounts();
  add(c, round(1, [cast(1, 'a1', 'trap', 50, 50), cast(1, 'b1', 'wall', 50, 50, 'B')]), new Set(['B']));
  assert.equal(c.rounds.get('A|testmap|attack'), undefined);
  assert.equal(c.rounds.get('B|testmap|defend')?.rounds, 1);
  assert.equal(c.agentRounds.get('B|testmap|defend|ag-b1')?.rounds, 1);
  assert.deepEqual([...c.abilities.keys()], ['B|testmap|defend|b1|ag-b1|wall']);
});

test('an Operator counts once per player per time band, and buy-phase samples are left out', () => {
  assert.deepEqual([opBand(-1), opBand(0), opBand(19.9), opBand(20), opBand(39.9), opBand(40)], [null, 0, 0, 1, 1, 2]);
  const c = emptyCounts();
  add(
    c,
    round(
      1,
      [],
      [
        op(-2, 'a1', 350, 250),
        op(8, 'a1', 50, 50),
        op(2, 'a1', 150, 50),
        op(25, 'a1', 50, 50),
        op(28, 'a1', 350, 50),
        op(70, 'a1', 50, 50)
      ]
    ),
    new Set(['A'])
  );
  assert.deepEqual(cells(c.operator.get('A|testmap|attack|a1|ag-a1|0')), [9, 1]); // first sample in the band, at 2 s
  assert.deepEqual(cells(c.operator.get('A|testmap|attack|a1|ag-a1|1')), [8, 1]);
  assert.deepEqual(cells(c.operator.get('A|testmap|attack|a1|ag-a1|2')), [8, 1]);
});

test('the whole-team Operator count takes each round once per cell, even with two Operators', () => {
  const c = emptyCounts();
  add(c, round(1, [], [op(3, 'a1', 50, 50), op(4, 'a2', 60, 60), op(5, 'a3', 350, 250)]), new Set(['A']));
  add(c, round(2, [], [op(3, 'a1', 50, 50)]), new Set(['A']));
  assert.deepEqual(cells(c.operator.get(`A|testmap|attack|${ALL}|${ALL}|0`)), [3, 1, 8, 2]);
  assert.deepEqual(cells(c.operator.get('A|testmap|attack|a1|ag-a1|0')), [8, 2]);
});

test('a player is seen in a round through casts, Operator samples or kills', () => {
  const c = emptyCounts(), r = round(1, [cast(1, 'a1', 'trap', 50, 50)]);
  r.kills.push({ t: 10, killer: 'b1', killerTeam: 'B', victim: 'a2', victimTeam: 'A', at: null, from: null });
  add(c, r, new Set(['A', 'B']));
  assert.equal(c.playerRounds.get('A|testmap|attack|a1')?.rounds, 1);
  assert.equal(c.playerRounds.get('A|testmap|attack|a1|ag-a1')?.rounds, 1);
  assert.equal(c.playerRounds.get('A|testmap|attack|a2')?.rounds, 1);
  assert.equal(c.playerRounds.get('B|testmap|defend|b1')?.rounds, 1);
});

test('the outline keeps busy cells only, and the grid covers the points', () => {
  const r = round(1, [cast(1, 'a1', 'x', 50, 50), cast(1, 'a1', 'x', 60, 60), cast(1, 'a1', 'x', 350, 250)]);
  r.kills.push({
    t: 1,
    killer: null,
    killerTeam: null,
    victim: 'a2',
    victimTeam: 'A',
    at: { x: 55, y: 55 },
    from: null
  });
  assert.deepEqual(outline([r], g, 2), [8]);
  const grid = makeGrid([{ x: 120, y: -30 }, { x: 980, y: 410 }], 100, 0);
  assert.deepEqual(grid, { x0: 100, y0: -100, cell: 100, cols: 9, rows: 6 });
  assert.notEqual(cellOf({ x: 980, y: 410 }, grid), null);
});

test('a round where the player did nothing still counts as played', () => {
  const c = emptyCounts(), rs = [round(1, [cast(1, 'a1', 'trap', 50, 50)]), round(2)];
  for (const r of rs) addRound(c, r, g, new Set(['A']), lineups(rs));
  assert.equal(c.playerRounds.get('A|testmap|attack|a1')?.rounds, 2);
  assert.equal(c.playerRounds.get('A|testmap|attack|a1|ag-a1')?.rounds, 2);
});

test('a place counts a round once, and counts the games behind it', () => {
  const c = emptyCounts(), two = { ...round(1, [cast(2, 'a1', 'trap', 150, 50)]), game: 'h' };
  add(
    c,
    round(1, [cast(1, 'a1', 'trap', 50, 50), cast(2, 'a1', 'trap', 150, 50), cast(3, 'a1', 'trap', 350, 50)]),
    new Set(['A'])
  );
  add(c, two, new Set(['A']));
  const s = summarise(c.abilities.get('A|testmap|attack|a1|ag-a1|trap')!, near);
  assert.deepEqual(s.cells, [8, 1, 1, 9, 2, 2, 11, 1, 1]);
  assert.deepEqual(s.places, [0, 2, 2, 1, 1, 1]); // round 1 used two cells of place 0 and still counts once
  assert.deepEqual(s.total, [2, 2]);
  assert.deepEqual([c.rounds.get('A|testmap|attack')?.rounds, c.rounds.get('A|testmap|attack')?.games.size], [2, 2]);
});

test('each count keeps the first use in that cell, whatever order the casts arrive in', () => {
  const c = emptyCounts();
  add(c, round(4, [cast(9, 'a1', 'trap', 50, 50), cast(-3, 'a1', 'trap', 60, 60)]), new Set(['A']));
  assert.deepEqual(c.abilities.get('A|testmap|attack|a1|ag-a1|trap')?.get(8), [{ game: 'g', round: 4, t: -3 }]);
});

test('Lotus before patch 12.05 is a map of its own', () => {
  assert.equal(mapVersion('lotus', '11.07'), 'lotus-before-12.05');
  assert.equal(mapVersion('lotus', '12.04'), 'lotus-before-12.05');
  assert.equal(mapVersion('lotus', '12.05'), 'lotus');
  assert.equal(mapVersion('lotus', '12.11'), 'lotus');
  assert.equal(mapVersion('haven', '11.07'), 'haven');
  assert.throws(() => mapVersion('lotus', ''));
});

test('Pearl changes at 11.08, while Split has one version', () => {
  assert.equal(mapVersion('pearl', '11.00'), 'pearl-before-11.08');
  assert.equal(mapVersion('pearl', '11.07'), 'pearl-before-11.08');
  assert.equal(mapVersion('pearl', '11.08'), 'pearl');
  assert.equal(mapVersion('pearl', '12.00'), 'pearl');
  assert.equal(mapVersion('split', '11.00'), 'split');
});

test('base map and publishable versions keep old Pearl out of counts', () => {
  assert.equal(baseMap('lotus-before-12.05'), 'lotus');
  assert.equal(baseMap('pearl-before-11.08'), 'pearl');
  assert.equal(baseMap('split'), 'split');
  const rounds = ['11.07', '11.08'].map((patch, i) => forMap({ ...round(i + 1), map: 'pearl' }, patch));
  assert.deepEqual(rounds.map((r) => r.map), ['pearl-before-11.08', 'pearl']);
  const c = emptyCounts();
  for (const r of rounds.filter((r) => publishableMap(r.map))) add(c, r, new Set(['A']));
  assert.equal(c.rounds.get('A|pearl|attack')?.rounds, 1);
  assert.equal(c.rounds.has('A|pearl-before-11.08|attack'), false);
  assert.equal(publishableMap('lotus-before-12.05'), true);
  assert.equal(publishableMap('split'), true);
});

test('points are turned to match the minimap, and the round itself is left alone', () => {
  const r = round(1, [cast(1, 'a1', 'trap', 10, 20)]), m = forMap(r, '12.05');
  assert.deepEqual([m.casts[0].x, m.casts[0].y], [20, 10]);
  assert.deepEqual([r.casts[0].x, r.casts[0].y], [10, 20]);
});

test('a cell takes the name that is nearest on foot, not through a wall', () => {
  // Row 0 is open; cell 5 (row 1) is a wall, and 4, 6, 7 are open below it.
  const floor = [0, 1, 2, 3, 4, 6, 7], left = { x: 50, y: 150 }, right = { x: 250, y: 150 };
  const n = nameCells(g, floor, [left, right], 1);
  assert.deepEqual([n.near[4], n.near[6], n.near[7], n.near[0]], [0, 1, 1, 0]);
  assert.equal(n.next[6], -1);
  assert.equal(n.next[1], 1); // about halfway, so both names are kept
  const walled = nameCells(g, [0, 4, 8, 9, 10, 6, 2], [{ x: 50, y: 250 }, { x: 250, y: 50 }], 1);
  assert.equal(walled.near[2], 1); // two cells from the first label in a straight line, but only reachable from the second
});
