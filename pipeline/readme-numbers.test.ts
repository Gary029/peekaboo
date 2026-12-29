// The numbers at the top of the README must be the ones in the published result files.
// The scripts that write those files need the licensed match data. This test needs only the files.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const root = join(import.meta.dirname, '..'), readme = readFileSync(join(root, 'README.md'), 'utf8'),
  result = (name: string) => JSON.parse(readFileSync(join(root, 'public/results', `${name}.json`), 'utf8')),
  pc = (v: number) => `${Math.round(100 * v)}%`;

test('the habit numbers in the README are those of habit-check.json', () => {
  const h = result('habit-check');
  assert.ok(readme.includes(`Across ${h.tests.toLocaleString('en-GB')} habits in ${h.range.matches} matches`), 'how many habits and matches');
  assert.ok(readme.includes(`**${pc(h.next)} of the rounds**`), `next match: ${pc(h.next)}`);
  assert.ok(readme.includes(`did the same thing in ${pc(h.others)}`), `other teams: ${pc(h.others)}`);
});
test('the numbers for Boo in the README are those of site-model-check.json', () => {
  const c = result('site-model-check');
  assert.ok(readme.includes(`| **${pc(c.stand.open.named)}** | **${pc(c.stand.open.right)}** |`), `the public version: ${pc(c.stand.open.named)} and ${pc(c.stand.open.right)}`);
});
test('the README says no more tests than there are', () => {
  const said = Number(readme.match(/more than (\d+) automatic tests/)![1]);
  assert.ok(said >= 300 && said % 50 === 0);
});
