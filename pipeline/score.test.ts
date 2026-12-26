import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPlants, makeAreas, nearest } from './plays.ts';
import { Habits } from './score.ts';

test('a team with no history gets the league chance', () => {
  const h = new Habits(20);
  for (let i = 0; i < 100; i++) h.add('x', 'c', i < 80 ? 'A' : 'B');
  assert.equal(h.chance('new', 'c', 'A'), h.leagueChance('c', 'A'));
});
test('a rare play is more surprising than a common one, and never infinite', () => {
  const h = new Habits(20);
  for (let i = 0; i < 100; i++) h.add('x', 'c', i < 95 ? 'A' : 'B');
  assert.ok(h.surprise('x', 'c', 'B') > 3 && h.surprise('x', 'c', 'A') < 0.2);
  assert.ok(Number.isFinite(h.surprise('x', 'c', 'never seen')));
});
test('chances over every seen choice, plus the spare count, add up to 1', () => {
  const h = new Habits(5);
  for (const c of ['A', 'A', 'B', 'C']) h.add('x', 'c', c);
  h.add('y', 'c', 'C');
  const total = ['A', 'B', 'C', 'unseen'].reduce((s, c) => s + h.chance('x', 'c', c), 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
});
test('plants fall into separate sites and strays are ignored', () => {
  const near = (x: number) => Array.from({ length: 50 }, (_, i) => ({ x: x + (i % 7) * 40, y: i % 5 * 40 }));
  assert.equal(groupPlants([...near(0), ...near(5000), { x: 20000, y: 0 }]).length, 2);
});
test('areas are the same on every run', () => {
  const pts = Array.from({ length: 300 }, (_, i) => ({ x: (i * 37) % 1000, y: (i * 91) % 1000 }));
  assert.deepEqual(makeAreas(pts, 6), makeAreas(pts, 6));
  assert.ok(nearest(pts[0], makeAreas(pts, 6)) < 6);
});
