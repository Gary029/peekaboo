import test from 'node:test';
import assert from 'node:assert/strict';
import { surpriseEvidence, surprisePercent, surpriseChoice } from '../src/surprise-text.ts';
import type { SurprisesData } from './surprises.ts';

test('a practice card finds the selected time or gun surprise, not an unrelated entry', () => {
  const data = {
    lists: {
      'team|haven': [
        { id: 'time|1', foe: 'X', round: 3, own: { n: 1, total: 20 } },
        { id: 'gun|2', foe: 'Y', round: 5, own: { n: 0, total: 25 } }
      ]
    }
  } as unknown as SurprisesData;
  assert.equal(surpriseEvidence(data, 'team', 'haven', 'time|1'), 'Seen against X, round 3. Other matches: 1 of 20.');
  assert.equal(surpriseEvidence(data, 'team', 'haven', 'gun|2'), 'Seen against Y, round 5. Other matches: 0 of 25.');
  assert.equal(surpriseEvidence(data, 'team', 'split', 'gun|2'), null);
});

test('small nonzero chances do not become zero and timing bands keep their punctuation', () => {
  assert.equal(surprisePercent(0.0016), 'under 1%');
  assert.equal(surprisePercent(0), '0%');
  assert.equal(surprisePercent(0.042), '4%');
  assert.equal(surpriseChoice('0-15 s'), '0–15 s');
  assert.equal(surpriseChoice('before start'), 'before the round starts');
  assert.equal(surpriseChoice('later'), 'after 60 s');
});
