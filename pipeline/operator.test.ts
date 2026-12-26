// Tests who holds the Operator, with made-up rows.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Row } from '../src/data.ts';
import { holders } from '../src/operator.ts';

const row = (player: string, agent: string, band: string, places: number[], n: number): Row =>
  ['t', 'haven', 'defend', player, agent, band, [], places, [n, 2]];
const d = {
  operator: [
    row('*', '*', '0', [1, 30, 2], 30), row('a', 'jett', '0', [1, 5, 2, 4, 15, 2], 20), row('a', 'jett', '1', [2, 4, 1], 4),
    row('b', 'jett', '0', [1, 10, 2], 10), row('c', 'neon', '0', [1, 2, 1], 2), row('e', 'jett', '0', [1, 9, 1], 9)
  ],
  playerRounds: {
    't|haven|defend|a|jett': [40, 3], 't|haven|defend|b|jett': [15, 2],
    't|haven|defend|c|neon': [40, 3], 't|haven|defend|e|jett': [10, 1]
  } as Record<string, [number, number]>
};

test('holders are sorted by share, with the place seen most in each part of the round', () => {
  const h = holders(d, 't|haven|defend', 3, 15);
  assert.deepEqual(h.map((x) => x.player), ['b', 'a']);
  assert.deepEqual(h[1].bands, [{ n: 20, place: 4, at: 15 }, { n: 4, place: 2, at: 4 }, { n: 0, place: -1, at: 0 }]);
});
test('the other side has no holders', () => assert.deepEqual(holders(d, 't|haven|attack', 3, 15), []));
