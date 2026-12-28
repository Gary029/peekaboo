// Holds the mistake that Junie found on 28 December 2026: a match must never learn from its own rounds (docs/reviews/07-junie-recounts-open-sites.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earlier, matchTimes } from './earlier.ts';

const round = (game: string, minute: number) => ({ game, date: `2026-07-20T18:${String(minute).padStart(2, '0')}:00Z` });
const over = [round('over', 1), round('over', 9)], long = [round('long', 5), round('long', 40)], now = [round('now', 20), round('now', 22), round('now', 24)], next = [round('next', 50)],
  rows = [...now].reverse().concat(next, long, over), times = matchTimes(rows);

test('no round of the tested match is in what it learns from, not even its first one', () => {
  assert.ok(earlier(rows, 'now', times).every((r) => r.game !== 'now'));
  // The old rule compared single rounds, and let the first round of the match in.
  assert.ok(rows.some((r) => r.game === 'now' && r.date < now[2].date));
});
test('only matches that were already over count', () => {
  assert.deepEqual(earlier(rows, 'now', times).map((r) => r.game), ['over', 'over']);
  assert.deepEqual(earlier(rows, 'over', times), []);
});
test('the order of the rows does not matter', () => {
  assert.deepEqual(times.get('now'), { start: now[0].date, last: now[2].date });
});
