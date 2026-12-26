import assert from 'node:assert/strict';
import test from 'node:test';
import { PLACES, type Place } from './places.ts';

const unique = (places: Place[]) => ({
  names: new Set(places.map((p) => p.name)).size === places.length,
  points: new Set(places.map((p) => `${p.x}|${p.y}`)).size === places.length,
});

test('duplicate names and duplicate points are detected independently', () => {
  const places: Place[] = [
    { name: 'One', kind: 'area', x: 1, y: 2 },
    { name: 'Two', kind: 'area', x: 3, y: 4 },
  ];
  assert.deepEqual(unique(places), { names: true, points: true });
  assert.deepEqual(unique([places[0], { ...places[1], name: 'One' }]), { names: false, points: true });
  assert.deepEqual(unique([places[0], { ...places[1], x: 1, y: 2 }]), { names: true, points: false });
});

test('Split and Pearl have unique place names and points', () => {
  for (const [map, count] of [['split', 24], ['pearl', 25]] as const) {
    assert.ok(PLACES[map], `${map} is present`);
    assert.equal(PLACES[map].length, count);
    assert.deepEqual(unique(PLACES[map]), { names: true, points: true }, map);
  }
  assert.deepEqual(
    PLACES.pearl.find((p) => p.name === 'Mid Shops'),
    { name: 'Mid Shops', kind: 'area', x: 800, y: -1450 }
  );
  assert.equal(PLACES.pearl.some((p) => p.name === 'B Club'), false);
});
