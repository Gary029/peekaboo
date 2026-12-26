import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { abilityKind, listed } from '../src/ability-kinds.ts';

const { league } = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8')) as {
  league: Record<string, unknown>
};
const inData = new Set(Object.keys(league).map((k) => k.split('|')[3]));

test('every listed ability is a real name in the data, so a spelling mistake cannot hide', () => {
  assert.deepEqual(listed.filter((a) => !inData.has(a)), []);
  assert.equal(new Set(listed).size, listed.length);
});
test(
  'unknown abilities and pure movement get the plain effect',
  () => { for (const a of ['tailwind', 'stars', 'not-an-ability']) assert.equal(abilityKind(a), 'other'); }
);
test(
  'one of each kind',
  () => assert.deepEqual(
    ['ruse', 'leer', 'high-tide', 'turret', 'recon-bolt', 'snake-bite'].map(abilityKind),
    ['smoke', 'flash', 'wall', 'trap', 'scout', 'burn']
  )
);
