import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { callText, heardResult, hearPlayer, isEcho, jobText, type Orders } from '../src/player-side.ts';
import type { LiveData } from './live.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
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

test('Boo understands what a player says between tries', () => {
  for (const s of ['it worked', 'I did my job', 'yes', 'Done!']) assert.equal(ask(s).kind, 'good', s);
  for (const s of
    ['it didn\'t work', 'that did not work', 'I failed', 'I missed it', 'no', 'I didn\'t do my job']) assert.equal(
    heardResult(s),
    'bad',
    s
  );
  for (const s of ['what\'s my job?', 'remind me', 'next try', 'I\'m ready', 'what do I do']) assert.equal(
    ask(s).kind,
    'job',
    s
  );
  assert.equal(ask('how am I doing').kind, 'score');
  assert.equal(ask('take that back').kind, 'undo');
  assert.equal(ask('banana pancakes').kind, 'none');
  assert.equal(ask('').kind, 'none');
});
test('questions are answered from the plan first, then from the counts', () => {
  assert.equal(say('call one'), callText(o, 0));
  assert.equal(say('what is call 3'), callText(o, 2));
  assert.match(callText({ ...o, calls: [] }, 1), /no call 2/);
  const i = o.calls.findIndex((c) => c.title.includes('Alarmbot'));
  assert.equal(say('what if I see the alarm bot'), callText(o, i));
  assert.match(say('what is at B'), /^At B, expect .* rounds/);
  assert.match(say('what do they have at garage'), /Garage/);
});
test('Boo answers who trades, who smokes, and what they do on attack', () => {
  const x = { ...o, people: read('usual')[`${o.team}|haven`]?.people ?? [] },
    by = (name: string, s: string) => {
      const a = hearPlayer(d, live, x, s, x.jobs.find((j) => j.name === name)!.player);
      return a.kind === 'answer' ? a.say : a.kind;
    };
  assert.match(by('gia', 'who trades me?'), /^On attack, [^ ]+ trades you\.$/);
  assert.match(by('gia', 'where do I smoke?'), /^Smoke the way in with Dark cover\..* you often stand at /);
  assert.equal(by('leelee', 'where do I smoke'), 'gia has the smoke.');
  assert.match(by('gia', 'what if it doesn\'t come'), /^If it does not come, /);
  assert.match(by('gia', 'who has the operator'), /holds the Operator|Nobody stands out/);
  assert.match(by('gia', 'they rush B, what do I do?'), /they attack/);
  assert.match(by('gia', 'where does melya stand?'), /melya/);
  assert.equal(by('gia', 'what do I do'), 'job');
  const job = x.jobs.find((j) => j.name === 'gia')!;
  assert.equal(by('gia', 'what do I do on defence?'), job.text.split('\n')[1]);
  assert.equal(by('gia', 'what do I do on attack'), job.text.split('\n')[0]);
  assert.equal(by('gia', 'what can they read about me'), job.tell);
});
test('Boo answers the short questions a player really asks', () => {
  const u = read('usual')[`${o.team}|haven`], x = { ...o, people: u.people, sites: u.sites }, me = o.jobs[0].player,
    of = (s: string) => {
      const a = hearPlayer(d, live, x, s, me, read('spike'));
      return a.kind === 'answer' ? a.say : a.kind;
    };
  assert.match(of('who\'s got the op'), /Operator/);
  assert.match(of('whos leading'), /leads call 1\./);
  assert.match(of('who leads call two'), /^[^ ]+ leads call 2\.$/);
  assert.match(of('what\'s the plan'), /^Call 1 is /);
  assert.match(of('where do they plant'), /^They planted most at [ABC]: \d+ of \d+ rounds\.$/);
  for (const s of ['they planted C', 'they planted C, what now?', 'what do they do after the plant']) assert.match(of(s), /^Expect |nothing|no clear/, s);
  assert.match(of('what does the viper do'), /Toxic screen/);
  assert.match(of('where does the alarmbot go'), /Alarmbot/);
  assert.equal(of('repeat'), 'job');
  for (const s of ['where should I stand', 'should I peek', 'what about the pistol']) assert.match(of(s), /Ask your coach/, s);
});
test('the coach\'s own words are used', () => {
  const j = o.jobs[0];
  assert.equal(jobText({ ...o, jobs: [{ ...j, text: 'Break the Alarmbot.' }] }, j.player), 'Break the Alarmbot.');
  assert.equal(jobText(o, 'nobody'), '');
});
test('Boo does not answer itself', () => {
  assert.ok(isEcho('if we see melya toxic screen', callText(o, 0)));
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
