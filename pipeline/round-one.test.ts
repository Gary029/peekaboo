// What five reviewers found on 29 December 2026, so that it stays fixed. Each test says what went wrong before.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { hear } from '../src/listen.ts';
import { fresh, type Now } from '../src/live-logic.ts';
import { jobDrift, jobsFor, ourFive, pickCalls, splitDo, weAttack } from '../src/match-plan.ts';
import { joinFiles, readRounds } from '../src/own-rounds.ts';
import { hearPlayer, stays, type Orders } from '../src/player-side.ts';
import { useModel } from '../src/understand.ts';
import { coversFor, wayOf } from '../src/way-in.ts';
import type { LiveData } from './live.ts';
import type { WaysFile } from './ways-types.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
useModel(read('boo-model'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike = read('spike'), ways: WaysFile = read('ways'), last = read('look-back').last;
function plan(name: string, map: string): Orders {
  const team = Object.keys(d.teams).find((t) => d.teams[t] === name)!, five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last), at = calls.map((_, i) => wayOf(d, ways, map, calls, calls, i)),
    people = usual[`${team}|${map}`]?.people ?? [], covers = coversFor(d, ways, people, team, map, at, calls, five);
  return { team, map, calls, jobs: jobsFor(d, live, team, map, calls, five, at.map((w) => w?.from ?? null), covers), covers, ways: at.filter((w) => w !== null), foeWays: ways.foes[`${team}|${map}`] ?? null, people } as Orders;
}
const ask = (o: Orders, name: string, s: string) => { const a = hearPlayer(d, live, o, s, o.jobs.find((j) => j.name === name)?.player ?? '', spike); return a.kind === 'answer' ? a.say : a.kind; },
  after = (map: string, ...said: string[]) => said.reduce<Now>((n, s) => hear(d, map, n, s).now, fresh('attack'));
const fly = plan('FlyQuest Red', 'haven'), sen = plan('SEN Otters', 'pearl');

test('Boo does not turn a question round', () => {
  assert.match(ask(sen, 'gia', 'not call 1, call 2. who leads'), /leads? call 2\.$/i);
  assert.match(ask(fly, 'sarie', 'who does leelee trade'), /leelee trades marceline/);
  assert.doesNotMatch(ask(fly, 'sarie', 'who trades leelee'), /leelee trades/);
  assert.match(ask(sen, 'yunie', 'what does sarei do on call 1'), /^sarie/, 'two letters the wrong way round');
  assert.match(ask(fly, 'yunie', 'call 3 who has c'), /hold C Site/);
});
test('Boo tells the job of another player as theirs, not as yours', () => {
  for (const o of [fly, sen]) for (const j of o.jobs) assert.doesNotMatch(ask(o, '', `what does ${j.name} do on defence`), /\btrades you\b/, j.name);
});
test('Boo knows who stays behind, and does not send that player in', () => {
  const i = fly.calls.findIndex((_, k) => fly.jobs.some((j) => stays(fly, j.player, k))), j = fly.jobs.find((x) => stays(fly, x.player, i))!;
  assert.ok(j);
  assert.doesNotMatch(ask(fly, j.name, `what do i do on call ${i + 1}`), /Way in:/);
  assert.match(ask(fly, '', `who stays back on call ${i + 1}`), new RegExp(`${j.name} stays at `));
});
test('a full site has an answer, also when it is asked as "what if"', () => {
  assert.match(ask(sen, '', 'should we go a or b, three on b'), /^Three or more at B Site means it is full\. Go to A Site/);
  assert.match(ask(plan('The Spiders', 'split'), '', 'what if three are at B early?'), /^Three or more at B Site means it is full/);
});
test('times and corrections are heard as people say them', () => {
  assert.equal(after('split', '3 on b, 1 min left').t, 40);
  assert.equal(after('split', '3 on b, 60s left').t, 40);
  assert.equal(after('split', '3 on b 15s in').t, 15);
  assert.equal(after('haven', '3 showing C').t, null, 'the s of "showing" is no second');
  for (const s of ['not b, a', 'no i mean a']) assert.deepEqual(after('pearl', '3 at b', s).stand, { A: 3 }, s);
  assert.deepEqual(after('pearl', 'does may2 go b ramp a lot').stand, {}, 'a question is no report');
});
test('the plan itself: every call can be done, and every job fits the plan', () => {
  for (const key of Object.keys(usual)) {
    const [team, map] = key.split('|');
    if (team === CLOUD9_GC || !d.teams[team] || !d.maps[map]) continue;
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last);
    // Ours are attack calls against habits; at most one of them is about their defence habit.
    for (const c of calls) if (/while the others go/.test(c.detail)) assert.ok(five.some((p) => c.detail.includes(`${p.name} watches `)), c.detail);
    if (!calls.some((c) => c.title.trim())) continue;
    for (const j of jobsFor(d, live, team, map, calls, five)) assert.equal(jobDrift(j.text, j.name, calls, five), '', `${key} ${j.text}`);
    assert.ok(calls.every((c) => splitDo(c.detail)[0].length > 0 && typeof weAttack(c.title) === 'boolean'));
  }
});
test('a second file with rounds joins the first, and the same line counts once', () => {
  const head = 'date,team,against,map,side,round,player,agent,second,place,ability\n', a = `${head}2026-12-20,Us,Scrim,haven,Defence,1,ann,omen,10,A site,\n`, b = `${head}2026-12-20,Us,Scrim,haven,Defence,1,ann,omen,10,A site,\n2026-12-21,Us,Scrim,haven,Defence,1,ann,omen,10,A site,\n`;
  assert.equal(joinFiles(a, b).trim().split('\n').length, 3);
  assert.equal(joinFiles('', b).trim(), b.trim());
});
test('a short team name is no typing mistake of another short one', () => {
  assert.equal(readRounds(`date,team,against,map,side,round,player,agent,second,place,ability\n2026-12-20,Us,Scrim,haven,Defence,1,ann,omen,10,A Site,\n`, d).length, 1);
});
test('a small typing mistake in an ability is named, not counted as something new', () => {
  const site = Object.values(d.maps.haven.places).find((p) => p.name === 'A Site')!.name;
  assert.throws(() => readRounds(`date,team,against,map,side,round,player,agent,second,place,ability\n2026-12-20,Us,Scrim,haven,Defence,1,ann,killjoy,10,${site},Alarmbott\n`, d), /Alarmbott.*[Aa]larmbot/);
});
