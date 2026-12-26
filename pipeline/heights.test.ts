import assert from 'node:assert/strict';
import test from 'node:test';
import { groundHeights } from './heights.ts';

test('height is the middle value, gaps are filled from neighbours, and walls stay empty', () => {
  const h = groundHeights(
    { cols: 4, rows: 2 },
    [0, 1, 2, 6],
    new Map([[0, [100, 100, 9999, 100]], [2, [500, 500, 500, 500]], [6, [700]]])
  );
  assert.deepEqual(h, [0, 2, 4, null, null, null, 4, null]);
});
