import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { freeLine, visibleLabels } from '../src/label-layout.ts';

test('screen labels keep earlier labels and restore hidden labels when the view changes', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom });
  const site = box(0, 0, 2, 2), area = box(1, 1, 3, 3), other = box(2, 2, 4, 4);
  assert.deepEqual(visibleLabels([site, area, other]), [true, false, true]);
  assert.deepEqual(visibleLabels([site, box(4, 4, 5, 5), other]), [true, true, true]);
  assert.deepEqual(visibleLabels([]), []);
});
test('a label moves line by line until it is free, and says when there is no room', () => {
  const box = { left: 0, right: 10, top: 0, bottom: 2 }, up = (n) => ({ ...box, top: 2 * n, bottom: 2 * n + 2 });
  assert.equal(freeLine(box, [], 1), 0); assert.equal(freeLine(box, [up(0)], 1), 1); assert.equal(freeLine(box, [up(0), up(-1)], -1), -2);
  assert.equal(freeLine(box, [up(0), up(1), up(2)], 1), null); assert.equal(freeLine(box, [{ ...box, top: -2, bottom: 0.9 }], 1), 0.5);
});
