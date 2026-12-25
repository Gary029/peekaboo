import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { visibleLabels } from '../src/label-layout.ts';

test('screen labels keep earlier labels and restore hidden labels when the view changes', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom });
  const site = box(0, 0, 2, 2), area = box(1, 1, 3, 3), other = box(2, 2, 4, 4);
  assert.deepEqual(visibleLabels([site, area, other]), [true, false, true]);
  assert.deepEqual(visibleLabels([site, box(4, 4, 5, 5), other]), [true, true, true]);
  assert.deepEqual(visibleLabels([]), []);
});