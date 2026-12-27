import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { callText, heardResult, hearPlayer, isEcho, jobText, type Orders } from '../src/player-side.ts';
import type { LiveData } from './live.ts';
import { useModel } from '../src/understand.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
useModel(read('boo-model'));
const d: MapData = read('map'),
  live: LiveData = read('live'),
  usual: UsualData = read('usual'),
  id = (n: string) => Object.keys(d.teams).find((t) => d.teams[t] === n)!;
const orders = (team: string, map: string): Orders => {
  const five = ourFive(d, live, map),
    calls = pickCalls(d, usual, live, team, map, five);
  return { team, map, calls, jobs: jobsFor(d, live, team, map, calls, five) };
};
const o = orders(id('FlyQuest Red'), 'haven'),
  ask = (s: string) => hearPlayer(d, live, o, s),
  say = (s: string) => {
    const a = ask(s);
    assert.equal(a.kind, 'answer', s);
    return (a as { say: string }).say;
  };

test('American and British spelling give the same answer, and a question about a teammate is about them', () => {
  for (const [a, b] of [['where do they set up on defense', 'where do they set up on defence'], ['what do i do on offense', 'what do i do on attack']]) assert.deepEqual(ask(a), ask(b), a);
  const a = hearPlayer(d, live, o, 'whats leelee doing while im doing my thing', o.jobs.find((j) => j.name === 'yunie')!.player);
  assert.match((a as { say: string }).say, /^leelee/);
});
test('Boo understands what a player says between tries', () => {
  for (const s of ['it worked', 'I did my job', 'yes', 'Done!']) assert.equal(ask(s).kind, 'good', s);
  for (const s of
    ['it didn\'t work', 'that did not work', 'I failed', 'I missed it', 'no', 'I didn\'t do my job']) assert.equal(
    heardResult(s),
    'bad',
    s
  );
  for (const s of ['what\'s my job?', 'remind me', 'what do I do', 'repeat']) assert.equal(
    ask(s).kind,
    'job',
    s
  );
  assert.equal(ask('how am I doing').kind, 'score');
  assert.equal(ask('take that back').kind, 'undo');
  const other = ask('banana pancakes');
  assert.ok(other.kind === 'answer' && /only help with the match plan/.test(other.say));
  assert.equal(ask('').kind, 'none');
});
test('questions are answered from the plan first, then from the counts', () => {
  assert.equal(say('call one'), callText(o, 0));
  assert.equal(say('what is call 3'), callText(o, 2));
  assert.match(callText({ ...o, calls: [] }, 1), /no call 2/);
  const i = o.calls.findIndex((c) => c.title.includes('Alarmbot'));
  assert.equal(say('what if I see the alarm bot'), callText(o, i));
  assert.match(say('what is at B'), /^At B Site, expect .* rounds/);
  assert.match(say('what do they have at garage'), /Garage/);
});
test('Boo answers who trades, who smokes, and what they do on attack', () => {
  const x = { ...o, people: read('usual')[`${o.team}|haven`]?.people ?? [] },
    by = (name: string, s: string) => {
      const a = hearPlayer(d, live, x, s, x.jobs.find((j) => j.name === name)!.player);
      return a.kind === 'answer' ? a.say : a.kind;
    };
  assert.match(by('marceline', 'who trades me?'), /[^ ]+ trades you\./);
  assert.equal(by('gia', 'who trades me on defence'), 'On defence, nobody is near: you are alone at B Site, so stay alive and call for help.');
  assert.match(by('gia', 'where do I smoke?'), /^On attack, smoke [ABC] Site with Dark cover\. .*On defence, .* you often stood at .* They can read that/);
  assert.equal(by('leelee', 'where do I smoke'), 'You have no smoke. gia can smoke.');
  assert.match(by('gia', 'what if it doesn\'t come'), /^Say "no /);
  assert.match(by('gia', 'who has the operator'), /holds the Operator|Nobody stands out/);
  // Each site has its own answer, with the player's place and the teammates there.
  assert.match(by('gia', 'they rush B, what do I do?'), /^You hold B Site alone\./);
  assert.match(by('gia', 'they rush A'), /go to A Site and meet leelee and marceline/);
  assert.match(by('gia', 'they rush C'), /go to C Site and meet /);
  // Their wall, not our own smoke.
  assert.match(by('gia', 'what if the wall doesn\'t come'), /^Say "no Toxic screen"/);
  assert.match(by('gia', 'what if there is no alarmbot'), /^Say "no Alarmbot"/);
  assert.match(by('gia', 'who goes in first'), /^First in: /);
  assert.equal(by('gia', 'where do I put my trapwire'), 'sarie has Trapwire, not you. You play Omen.');
  assert.match(by('sarie', 'where do I put my trips'), /Trapwire/);
  assert.match(by('gia', 'what is marceline doing'), /^marceline \(Neon\): On attack/);
  assert.match(by('gia', 'if leelee dies'), /trade at once/);
  assert.match(by('gia', 'where does melya stand?'), /melya/);
  assert.equal(by('gia', 'what do I do'), 'job');
  const job = x.jobs.find((j) => j.name === 'gia')!;
  assert.equal(by('gia', 'what do I do on defence?'), job.text.split('\n')[1]);
  assert.equal(by('gia', 'what do I do on attack'), job.text.split('\n')[0]);
  assert.equal(by('gia', 'what can they read about me'), `${job.tell} Change it sometimes.`);
});
// The questions that simulated players and coaches asked and got a wrong answer to (26 December 2026).
test('questions about them, us and me are kept apart', () => {
  const x = { ...o, people: read('usual')[`${o.team}|haven`].people, lostPistol: 'After a lost pistol' },
    by = (name: string, s: string) => {
      const a = hearPlayer(d, live, x, s, x.jobs.find((j) => j.name === name)?.player ?? '');
      return a.kind === 'answer' ? a.say : a.kind;
    };
  for (const s of ['where does melya wall on attack', 'where does viper wall on attack']) assert.match(by('sarie', s), /^Expect melya's Toxic screen at A Garden when they attack/, s);
  assert.equal(by('gia', 'am i alone on b?'), 'Yes, on defence you hold B Site alone. Stay alive and call for help.');
  assert.match(by('sarie', 'they\'re rushing C'), /^You hold C Site/);
  for (const s of ['they\'re hitting B', 'B rush what do i do']) assert.match(by('gia', s), /^You hold B Site/, s);
  for (const s of ['do i go first', 'am i entry']) {
    assert.match(by('marceline', s), /^Yes, you go first on call \d/, s);
    assert.match(by('gia', s), /^No\. .* goes first on call/, s);
  }
  assert.match(by('marceline', 'do they have an op'), /^edith sometimes holds the Operator/);
  for (const s of ['what if we lose pistol', 'should we save after pistol']) assert.match(by('sarie', s), /^After a lost pistol/, s);
  assert.match(by('gia', 'do i flash for yunie'), /Paranoia\. Our idea: use it just before the first player goes in/);
  assert.match(by('gia', 'What do we do against their Viper wall?'), /^Call \d\. .*melya: Toxic screen/);
  // Nobody chosen: Boo asks, and does not say that nobody trades you.
  for (const s of ['who trades me?', 'do i go first']) assert.match(by('nobody', s), /^Which player are you\?/, s);
  assert.match(by('nobody', 'who holds C'), /yunie and sarie/);
});
test('Boo answers the short questions a player really asks', () => {
  const u = read('usual')[`${o.team}|haven`], x = { ...o, people: u.people, sites: u.sites }, me = o.jobs[0].player,
    of = (s: string) => {
      const a = hearPlayer(d, live, x, s, me, read('spike'));
      return a.kind === 'answer' ? a.say : a.kind;
    };
  assert.match(of('who\'s got the op'), /Operator/);
  assert.match(of('whos leading'), /^You lead call 1/);
  assert.match(of('who leads call two'), /^[^ ]+ leads call 2\.$/);
  assert.match(of('what\'s the plan'), /^Attack: [ABC] Site first/);
  assert.match(of('where do they plant'), /^They planted at [ABC] Site \d+ times, .* in \d+ rounds with a plant\.$/);
  for (const s of ['they planted C', 'they planted C, what now?']) assert.match(of(s), /^Meet first, then go in together/, s);
  assert.match(of('what does the viper do'), /Toxic screen/);
  assert.match(of('where does the alarmbot go'), /Alarmbot/);
  assert.equal(of('repeat'), 'job');
  assert.match(of('where do they stand after they plant'), /^We do not count where they stand/);
});
test('the coach\'s own words are used', () => {
  const j = o.jobs[0];
  assert.equal(jobText({ ...o, jobs: [{ ...j, text: 'Break the Alarmbot.' }] }, j.player), 'Break the Alarmbot.');
  assert.equal(jobText(o, 'nobody'), '');
});
test('Boo does not answer itself', () => {
  assert.ok(isEcho('watch for melya toxic screen', callText(o, 0)));
  assert.ok(!isEcho('call one', callText(o, 0)), 'a short question is never thrown away');
  assert.ok(!isEcho('what is at b site now', 'Good. 1 of 10 done.'));
});
test('every opponent and map gives readable answers', () => {
  for (const team of Object.keys(d.teams).filter((t) => t !== CLOUD9_GC)) for (const map of
    Object.keys(d.maps).filter((m) => !m.includes('-before-'))) {
    const x = orders(team, map);
    for (const s of ['call one', 'what is at A', 'what if I see the smoke']) {
      const a = hearPlayer(d, live, x, s);
      if (a.kind === 'answer') assert.doesNotMatch(a.say, /undefined|NaN|null/);
    }
    assert.equal(x.jobs.length, 5);
  }
});
