// The made-up sample (npm run sample) must keep showing what it says: planted habits are found, chance is not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { makeMatches, testHabits } from './sample.ts';

test('on made-up matches the rule finds the planted habits and nearly nothing without them', () => {
  const a = makeMatches(7), r = testHabits(a.matches, a.planted);
  assert.ok(r.plantedFound >= 0.9 * r.planted && r.byChance <= 2, JSON.stringify(r));
  assert.ok(r.next > r.others + 0.2, 'a real habit stays above the other teams in the next match');
  const b = makeMatches(7, 0), none = testHabits(b.matches, b.planted);
  assert.ok(none.habits <= 3, JSON.stringify(none));
  assert.deepEqual(testHabits(makeMatches(7).matches, a.planted), r, 'the same seed gives the same result');
});
