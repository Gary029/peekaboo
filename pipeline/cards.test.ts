import test from 'node:test';
import assert from 'node:assert/strict';
import { blended, draft, findHabits, isHabit, proof } from '../src/cards.ts';
import type { MapData } from '../src/data.ts';

// Made-up teams: no GRID data is used here.
const data = (over: Partial<MapData> = {}): MapData => ({
  minRounds: 15,
  bands: [],
  placed: ['trapwire'],
  spans: {},
  rounds: {},
  operator: [],
  maps: {
    m: {
      name: 'Testmap',
      label: 'Testmap',
      cell: 1,
      cols: 1,
      rows: 1,
      outline: [],
      near: [],
      next: [],
      places: [{ name: 'A Main', kind: 'area', col: 0, row: 0 }, { name: 'B Main', kind: 'area', col: 0, row: 0 }]
    }
  },
  teams: { T: 'Alpha' },
  players: { p: 'Pat' },
  lineup: { T: ['p'] },
  agentRounds: { 'T|m|defend|cypher': [40, 3], 'T|m|attack|cypher': [40, 3] },
  playerRounds: { 'T|m|defend|p|cypher': [40, 3], 'T|m|attack|p|cypher': [40, 3] },
  // 100 rounds by all teams, 40 of them ours. In A Main: 42 in all, 30 ours, so others do it 12 times in 60.
  league: { 'm|defend|cypher|trapwire': { rounds: 100, places: [0, 42, 1, 60] } },
  abilities: [['T', 'm', 'defend', 'p', 'cypher', 'trapwire', [], [0, 30, 3, 1, 8, 2], [38, 3]]], ...over,
});

test('few rounds are pulled towards the usual rate', () => {
  assert.equal(blended(0, 0, 0.4), 0.4);
  assert.equal(blended(20, 20, 0), 0.5);
});
test('a habit needs enough rounds, more than one match, and a clear gap', () => {
  assert.equal(isHabit(30, 40, 3, 0.2), true);
  assert.equal(isHabit(14, 14, 3, 0.2), false);
  assert.equal(isHabit(30, 40, 1, 0.2), false);
  assert.equal(isHabit(40, 40, 3, 0.95), false); // everybody does it
});
test('the usual rate leaves the team\'s own rounds out', () => {
  const [h, ...rest] = findHabits(data(), 'T', 'm');
  assert.equal(rest.length, 0);
  assert.deepEqual([h.place, h.n, h.rounds, h.usual, h.others], [0, 30, 40, 0.2, 60]);
  assert.equal(
    proof(data(), h),
    '30 of 40 rounds (75%) on Testmap defence, in 3 of 3 matches. Other teams\' Cypher players: 20% of 60 rounds.'
  );
});
test('players who left, and agents nobody else played, give no card', () => {
  assert.deepEqual(findHabits(data({ lineup: { T: ['new'] } }), 'T', 'm'), []);
  assert.deepEqual(findHabits(
    data({ league: { 'm|defend|cypher|trapwire': { rounds: 45, places: [0, 31] } } }),
    'T',
    'm'
  ), []);
});
test('smokes count as a habit on defence only', () => {
  const row = (side: string) => data({
    league: { [`m|${side}|cypher|dark-cover`]: { rounds: 100, places: [0, 42] } },
    abilities: [['T', 'm', side, 'p', 'cypher', 'dark-cover', [], [0, 30, 3], [38, 3]]]
  });
  assert.equal(findHabits(row('defend'), 'T', 'm').length, 1);
  assert.equal(findHabits(row('attack'), 'T', 'm').length, 0);
});
test('something used in the team\'s own spawn is not a habit', () => {
  const d = data();
  d.maps.m.places[0].name = 'Defender spawn';
  assert.deepEqual(findHabits(d, 'T', 'm'), []);
  d.maps.m.places[0].name = 'Attacker spawn';
  assert.equal(findHabits(d, 'T', 'm').length, 1);
});
test('drafts fit the limits of the screen and the server', () => {
  const [h] = findHabits(data(), 'T', 'm');
  for (const kind of ['stop', 'hide', 'rehearse'] as const) {
    const c = draft(data(), kind, h);
    assert.ok(c.title.length <= 120 && c.detail.length <= 300 && c.habit.length <= 200);
  }
});
