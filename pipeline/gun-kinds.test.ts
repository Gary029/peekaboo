import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUN_KINDS, kindOf } from '../src/gun-kinds.ts';

test('every gun in the published surprises has a toy', () => {
  const { lists } = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/surprises.json'), 'utf8')) as {
    lists: Record<string, { gun?: string }[]>
  };
  const guns = [...new Set(Object.values(lists).flat().flatMap((x) => x.gun ?? []))];
  assert.ok(guns.length > 0);
  for (const g of guns) assert.ok(kindOf(g), g);
});
test('an unknown gun gets no toy instead of a wrong one', () => assert.equal(kindOf('bandit'), null));
test(
  'all six kinds are used',
  () => assert.deepEqual(
    new Set(['ghost', 'spectre', 'judge', 'vandal', 'operator', 'odin'].map(kindOf)),
    new Set(GUN_KINDS)
  )
);
