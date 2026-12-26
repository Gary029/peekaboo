import assert from 'node:assert/strict';
import test from 'node:test';
import { abilityEffect, FUSE, knockedOut, KNOCK, LIFE, PLANT, REST, spikeBeat, STORY } from '../src/map-effects.ts';
import type { AbilityKind } from '../src/ability-kinds.ts';
import { standing } from '../src/round.ts';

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
test('every ability effect is on screen long enough to notice, and is gone at its end', () => {
  for (const kind of Object.keys(LIFE) as AbilityKind[]) {
    assert.ok(LIFE[kind] >= 2, kind);
    assert.ok(abilityEffect(kind, '#ff4d7d', 0.35).children.length > 1, kind);
    assert.equal(abilityEffect(kind, '#ff4d7d', 1).children.length, 0, kind);
  }
});
test('a player going out is shown to the end, also while the clock stands still', () => {
  assert.ok(KNOCK < REST);
  assert.ok(knockedOut('#ff4d7d', 0.35).children.length > 5);
  assert.equal(knockedOut('#ff4d7d', 1).children.length, 0);
});
test('the line under the map names who went out last and counts who still plays', () => {
  const five = { foe: 5, us: 5 };
  assert.equal(standing({}, 10, five), null);
  assert.equal(standing({ foe0: 12 }, 11, five), null, 'not out yet');
  assert.deepEqual(standing({ foe0: 12 }, 12, five), { newest: 'foe0', foe: 4, us: 5 });
  assert.deepEqual(standing({ foe0: 12, us3: 15 }, 20, five), { newest: 'us3', foe: 4, us: 4 });
  assert.deepEqual(standing({ foe0: 12, us3: 15 }, 13, five), { newest: 'foe0', foe: 4, us: 5 }, 'back in time');
  assert.equal(standing({ foe0: 12, foe1: 12 }, 12, five, 'foe1')?.newest, 'foe1', 'the one tapped last');
});
