import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { answerText, answerToTry, briefAnswer, findAnswers, eligibleAnswers, checkText } from '../src/answers.ts';
import type { Habit } from '../src/cards.ts';

const habit = { map: 'haven', side: 'defend', player: 'p', ability: 'recon-bolt', place: 2 } as Habit;
const use = (rounds: number, wins = 5) => ({ wins, rounds });
const answer = (rounds: number) => ({
  kind: 'ability' as const,
  ability: 'recon-bolt',
  place: 1,
  with: use(rounds),
  without: use(50 - rounds)
});
const entry = { ...habit, pooled: false, sampleSize: 50, answers: [answer(10), answer(20), answer(9)] };
const data = { habits: [entry] };
const maps = { haven: { places: [{ name: 'A' }, { name: 'C Lobby' }, { name: 'C' }] } } as any;

test('matches the whole ability habit, not another player, side, place, map or ability', () => {
  assert.equal(findAnswers(data, habit), entry);
  for (const [key, value] of
    Object.entries({ map: 'ascent', side: 'attack', player: 'q', ability: 'haunt', place: 1 })) {
    assert.equal(findAnswers(data, { ...habit, [key]: value }), undefined);
  }
  assert.equal(findAnswers(null, habit), undefined);
  assert.equal(findAnswers({ habits: [{ ...entry, team: 'other' }] }, { ...habit, team: 'team' }), undefined);
  assert.equal(findAnswers({ habits: [{ ...entry, agent: 'other' }] }, { ...habit, agent: 'agent' }), undefined);
  assert.equal(findAnswers({ habits: [{ ...entry, id: 'other' }] }, { ...habit, id: 'id' }), undefined);
});

test('requires a total of 15 and both groups of 10, sorts by frequency, and caps at three', () => {
  assert.deepEqual(eligibleAnswers(entry).map((a) => a.with.rounds), [20, 10]);
  assert.deepEqual(eligibleAnswers({ ...entry, sampleSize: 14 }), []);
  assert.deepEqual(eligibleAnswers({
    ...entry,
    answers: [answer(10), { ...answer(20), without: use(9) }]
  }).map((a) => a.with.rounds), [10]);
  assert.equal(eligibleAnswers({ ...entry, answers: [answer(10), answer(11), answer(12), answer(13)] }).length, 3);
  assert.deepEqual(eligibleAnswers({ ...entry, answers: [answer(60), { ...answer(10), with: use(10, 11) }] }), []);
  assert.equal(eligibleAnswers({
    ...entry,
    answers: [{ kind: 'timing', timing: 'before-15', with: use(20), without: use(30) }]
  }).length, 1);
  assert.equal(eligibleAnswers({
    ...entry,
    answers: [{ kind: 'timing', timing: '15-30', with: use(20), without: use(30) }]
  }).length, 1);
  assert.equal(eligibleAnswers({
    ...entry,
    answers: [{ kind: 'timing', timing: 'after-30', with: use(20), without: use(30) }]
  }).length, 1);
});

test('describes counts and writes a try without persisting result counts', () => {
  const a = answer(20);
  assert.equal(answerText(maps, 'haven', a), 'Recon bolt from C Lobby: won 5 of 20. Without it: 5 of 30.');
  assert.equal(briefAnswer(maps, 'haven', a), 'Recon bolt from C Lobby: won 5/20, 5/30 without.');
  assert.equal(answerToTry(maps, 'haven', a), 'Talk about Recon bolt from C Lobby: do we want it?');
  assert.equal(
    answerToTry(maps, 'haven', { kind: 'timing', timing: '15-30', with: use(20), without: use(20) }),
    'Talk about a first fight between fifteen and thirty seconds: do we want it?'
  );
});

test('the note uses plain points and falls back when the check is missing', () => {
  assert.equal(
    checkText({ tests: 67, earlier: 0.232, later: -0.011, better: 0.507 }),
    'What other teams did is what happened, not a promise. We checked 67 answers that looked best in earlier matches: they won 23 points more often then, and 1 point less often in later matches.'
  );
  assert.match(checkText(null), /may not do better later/);
  assert.equal(checkText({ tests: 0, earlier: 0.19, later: 0, better: 0 }), checkText(null));
  assert.equal(checkText({ tests: 5, earlier: null, later: 0, better: 0 }), checkText(null));
});
