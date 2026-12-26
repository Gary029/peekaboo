import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { makeSlices } from './slices.ts';
import type { Round } from './types.ts';

const agents = ['a', 'b', 'c', 'd', 'e'], other = ['a', 'b', 'c', 'd', 'f'];
const round = (game: string, n: number, patch: string, lineup = agents): Round & { patch: string } => ({
  series: 's', session: 1, game, round: n, patch, map: 'lotus', date: '2030-01-01',
  attack: { team: 'A', name: 'A', loadout: 0, agents: lineup },
  defend: { team: 'B', name: 'B', loadout: 0, agents: ['u', 'v', 'w', 'x', 'y'] },
  winner: 'A', winType: null, plant: null, end: 90, kills: [],
  casts: [
    { t: 1, team: 'A', player: 'p', agent: 'a', ability: 'smoke', x: 10, y: 10 },
    { t: 2, team: 'A', player: 'p', agent: 'a', ability: 'smoke', x: 20, y: 10 }
  ],
  operator: [
    { t: -1, team: 'A', player: 'p', agent: 'a', x: 10, y: 10 },
    { t: 5, team: 'A', player: 'p', agent: 'a', x: 10, y: 10 }
  ],
});
const grid = { x0: 0, y0: 0, cell: 100, cols: 2, rows: 1, near: [0, 0] };
const maps = { lotus: grid, 'lotus-before-12.05': grid };
const make = (rs: ReturnType<typeof round>[]) => makeSlices(
  rs,
  Object.fromEntries(rs.map((r) => [r.game, r.patch])),
  maps,
  new Set(['A', 'B'])
);

test('patch and exact lineup intersections count quiet rounds and deduplicate cells and places', () => {
  const quiet = { ...round('g1', 2, '12.05'), casts: [], operator: [] };
  const files = make([round('g1', 1, '12.05', [...agents].reverse()), quiet, round('g2', 1, '12.06', other)]);
  const file = files.find((f) => f.team === 'A' && f.map === 'lotus')!;
  assert.equal(file.version, 1);
  assert.equal(file.slices.length, 2);
  const first = file.slices.find((s) => s.patch === '12.05')!;
  assert.deepEqual(first.agents, agents);
  assert.deepEqual(first.rounds['A|lotus|attack'], [2, 1]);
  assert.deepEqual(first.playerRounds['A|lotus|attack|p|a'], [2, 1]);
  assert.deepEqual(first.abilities, [['A', 'lotus', 'attack', 'p', 'a', 'smoke', [0, 1, 1], [0, 1, 1], [1, 1]]]);
  assert.deepEqual(first.operator, [
    ['A', 'lotus', 'attack', 'p', 'a', '0', [0, 1, 1], [0, 1, 1], [1, 1]],
    ['A', 'lotus', 'attack', '*', '*', '0', [0, 1, 1], [0, 1, 1], [1, 1]],
  ]);
  assert.deepEqual(file.slices.find((s) => s.patch === '12.06')!.agents, other);
  assert.equal(JSON.stringify(file).includes('g1'), false);
});

test('historical Lotus is separate and old Pearl is excluded', () => {
  const pearl = { ...round('g3', 1, '11.07'), map: 'pearl' };
  const files = make([round('g1', 1, '12.04'), round('g2', 1, '12.05'), pearl]);
  assert.deepEqual(files.filter((f) => f.team === 'A').map((f) => f.map).sort(), ['lotus', 'lotus-before-12.05']);
});

test('incomplete lineups are retained as unknown, never advertised as exact five', () => {
  const file = make([round('g1', 1, '12.05', ['a', 'b'])]).find((f) => f.team === 'A')!;
  assert.equal(file.slices[0].agents, null);
  assert.deepEqual(file.slices[0].rounds['A|lotus|attack'], [1, 1]);
});

test('rejects lineups changing within a game and side because match totals cannot be summed', () => {
  assert.throws(() => make([round('g1', 1, '12.05'), round('g1', 2, '12.05', other)]), /lineup.*game/i);
});

test('all published slices add up to every map count, cell, place, and total', () => {
  const dir = join(import.meta.dirname, '../public/results/slices');
  assert.ok(existsSync(dir), 'slice files must be generated');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.ok(files.length > 0, 'slice files must be generated');
  const map = JSON.parse(readFileSync(join(dir, '../map.json'), 'utf8'));
  const totals: Record<string, Record<string, number[]>> = { rounds: {}, agentRounds: {}, playerRounds: {} };
  const rows: Record<string, Record<string, [Record<string, number[]>, Record<string, number[]>, number[]]>> = {
    abilities: {},
    operator: {}
  };
  const add = (a: number[], b: number[]) => {
    a[0] += b[0];
    a[1] += b[1];
  };
  for (const name of files) {
    assert.ok(statSync(join(dir, name)).size <= 1_000_000, `${name} exceeds 1 MB`);
    const file = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    assert.equal(name, `${file.team}-${file.map}.json`);
    for (const s of file.slices) {
      for (const kind of Object.keys(totals)) for (const [key, count] of
        Object.entries(s[kind])) add(totals[kind][key] ??= [0, 0], count as number[]);
      for (const kind of Object.keys(rows)) for (const row of s[kind]) {
        const key = row.slice(0, 6).join('|'), target = rows[kind][key] ??= [{}, {}, [0, 0]];
        for (const i of [0, 1] as const) for (let j = 0; j < row[6 + i].length; j += 3) add(target[i][row[6 + i][j]] ??=
          [0, 0], row[6 + i].slice(j + 1, j + 3));
        add(target[2], row[8]);
      }
    }
  }
  for (const kind of Object.keys(totals)) assert.deepEqual(totals[kind], map[kind], kind);
  for (const kind of Object.keys(rows)) {
    assert.equal(Object.keys(rows[kind]).length, map[kind].length, `${kind} row count`);
    for (const row of map[kind]) {
      const key = row.slice(0, 6).join('|'), actual = rows[kind][key];
      assert.ok(actual, `missing ${kind} ${key}`);
      for (const i of [0, 1] as const) {
        const expected: Record<string, number[]> = {};
        for (let j = 0; j < row[6 + i].length; j += 3) expected[row[6 + i][j]] = row[6 + i].slice(j + 1, j + 3);
        assert.deepEqual(actual[i], expected, `${kind} ${key} ${i === 0 ? 'cells' : 'places'}`);
      }
      assert.deepEqual(actual[2], row[8], `${kind} ${key} total`);
    }
  }
});
