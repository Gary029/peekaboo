import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSlices, sliceChoices } from '../src/slice-data.ts';
import type { SliceFile } from './slices.ts';

const row = (n: number): SliceFile['slices'][number]['abilities'][number] => [
  'T',
  'haven',
  'attack',
  'p',
  'a',
  'smoke',
  [0, n, 1],
  [1, n, 1],
  [n, 1]
];
const file: SliceFile = {
  version: 1, team: 'T', map: 'haven', slices: [
    {
      patch: '9.10',
      agents: ['a', 'b', 'c', 'd', 'e'],
      rounds: { 'T|haven|attack': [2, 1] },
      agentRounds: {},
      playerRounds: {},
      abilities: [row(1)],
      operator: []
    },
    {
      patch: '10.02',
      agents: ['a', 'b', 'c', 'd', 'e'],
      rounds: { 'T|haven|attack': [3, 1] },
      agentRounds: {},
      playerRounds: {},
      abilities: [row(2)],
      operator: []
    },
    {
      patch: '10.02',
      agents: ['a', 'b', 'c', 'd', 'f'],
      rounds: { 'T|haven|attack': [4, 1], 'T|haven|defend': [5, 1] },
      agentRounds: {},
      playerRounds: {},
      abilities: [row(3)],
      operator: []
    },
    {
      patch: '10.03',
      agents: null,
      rounds: { 'T|haven|attack': [1, 1] },
      agentRounds: {},
      playerRounds: {},
      abilities: [],
      operator: []
    },
  ]
};

test('patch threshold and exact five intersect, with numeric patch ordering', () => {
  const result = filterSlices(file, '10.02', 'a|b|c|d|e');
  assert.deepEqual(result.rounds['T|haven|attack'], [3, 1]);
  assert.deepEqual(result.abilities.map((r) => r[8][0]), [2]);
  assert.equal(filterSlices(file, '10.02', '').rounds['T|haven|attack'][0], 8);
});

test('choices use the selected side, order lineups by rounds and hide incomplete sets', () => {
  assert.deepEqual(sliceChoices(file, 'attack'), {
    patches: ['9.10', '10.02', '10.03'],
    lineups: [
      { key: 'a|b|c|d|e', agents: ['a', 'b', 'c', 'd', 'e'], rounds: 5 },
      { key: 'a|b|c|d|f', agents: ['a', 'b', 'c', 'd', 'f'], rounds: 4 }
    ],
  });
  assert.deepEqual(sliceChoices(file, 'defend').lineups.map((x) => x.rounds), [5]);
});
