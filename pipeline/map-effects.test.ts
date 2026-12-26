import assert from 'node:assert/strict';
import test from 'node:test';
import { FUSE, PLANT, spikeBeat, STORY } from '../src/map-effects.ts';

test('the planted spike never beats faster than twice a second', () => {
  let tops = 0, before = 0, up = true;
  const at: number[] = [];
  for (let s = PLANT; s < PLANT + FUSE; s += 0.01) {
    const v = spikeBeat(s).size;
    if (v < before && up) {
      at.push(s);
      tops++;
      up = false;
    }
    if (v > before) up = true;
    before = v;
  }
  assert.ok(tops >= 5);
  for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] >= 0.48, `${at[i] - at[i - 1]}`);
});
test('the spike is gone after the blast', () => {
  assert.equal(spikeBeat(1).there, true);
  assert.equal(spikeBeat(STORY).there, false);
});
