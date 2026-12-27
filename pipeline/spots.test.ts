// The exact spots a coach adds to a call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cellAt, cellOfPlace, spotCard, spotsOf, spotText } from '../src/spots.ts';
import type { MapData } from '../src/data.ts';
import { readPlan } from '../server/src/plan.ts';

const d = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8')) as MapData, g = d.maps.haven;
const place = g.places.findIndex((p) => p.name === 'C Long'), cell = cellOfPlace(g, place)!;

test('a spot is saved in the plan and comes back the same', () => {
  const card = spotCard(d, 'haven', { call: 0, cell, player: '1023', ability: 'dark-cover', when: 'before we go in' });
  const plan = readPlan({ title: 'Test', cards: [card] }), [s] = spotsOf(d, 'haven', plan.cards as never);
  assert.equal(spotText(s, true), 'gia: Dark cover on C Long, before we go in');
  assert.equal(s.call, 0);
  assert.equal(s.cell, cell);
});
test('every place can be chosen from the menu', () => {
  for (const [name, m] of Object.entries(d.maps)) m.places.forEach((p, i) => assert.notEqual(cellOfPlace(m, i), null, `${name} ${p.name}`));
});
test('a tap outside the map and a broken link give no spot', () => {
  assert.equal(cellAt(g, -20, -20), null);
  for (const habit of ['spot|0|999999|1023|dark-cover', 'spot|x|1|1023|dark-cover', 'spot|0||1023|dark-cover', 'spot'])
    assert.deepEqual(spotsOf(d, 'haven', [{ kind: 'spot', title: 'x', detail: '', habit }]), []);
});
