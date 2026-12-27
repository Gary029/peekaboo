// Boo reads the situation first. These are questions that Boo got wrong when it had never seen them (27 December 2026).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { hear } from '../src/listen.ts';
import { fresh } from '../src/live-logic.ts';
import { jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { myPage } from '../src/my-page.ts';
import { closest, hearPlayer, type Orders } from '../src/player-side.ts';
import type { LiveData } from './live.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike = read('spike');
const team = Object.keys(d.teams).find((t) => d.teams[t] === 'FlyQuest Red')!, five = ourFive(d, live, 'haven'),
  calls = pickCalls(d, usual, live, team, 'haven', five, read('look-back').last, spike),
  o: Orders = { team, map: 'haven', calls, jobs: jobsFor(d, live, team, 'haven', calls, five), people: usual[`${team}|haven`].people, sites: usual[`${team}|haven`].sites };
const ask = (name: string, s: string) => {
  const a = hearPlayer(d, live, o, s, o.jobs.find((j) => j.name === name)?.player ?? '', spike);
  return a.kind === 'answer' ? a.say : a.kind;
};

test('short and messy questions are about my own place', () => {
  assert.match(ask('yunie', 'yo on def where am i'), /^On defence you hold C Site with sarie/);
  assert.match(ask('gia', 'def site?'), /^On defence you hold B Site alone/);
  assert.match(ask('sarie', 'whats my atk role'), /^On attack/);
  assert.match(ask('sarie', 'yunie with me on site or nah'), /^Yes, on defence yunie holds C Site with you/);
  assert.match(ask('sarie', 'who trades me on B'), /^You hold C Site on defence, not B Site/);
  assert.match(ask('marceline', 'who has C'), /yunie and sarie hold C Site/);
});
test('Boo says so when nobody told it', () => {
  assert.match(ask('yunie', 'is jazzyk ulting rn'), /do not see the live game/);
  assert.match(ask('marceline', 'is melya lurking right now'), /do not see the live game/);
  assert.match(ask('gia', 'i messed up that last round what did i do wrong'), /did not see that round/);
  assert.match(ask('leelee', 'what are they gonna do next round'), /^Nobody can know that\. They planted/);
  for (const s of ['what did their coach tell them', 'what agents will they pick next map']) assert.match(ask('sarie', s), /^I do not know that/, s);
  assert.match(ask('marceline', 'the coach gave 5 calls whats the fifth'), /^The plan has \d calls, not more/);
});
test('questions about them use their numbers', () => {
  assert.match(ask('gia', 'their omen likes which site w smokes'), /theia's Dark cover/);
  assert.match(ask('gia', 'wich site they plant fastest'), /half of their \d+ plants there came in the first \d+ seconds/);
  assert.match(ask('sarie', 'who is their sentinel its cypher too right'), /^Their sentinel: Jazzyk1ns \(mostly Killjoy here\)/);
  assert.match(ask('gia', 'whats the second call'), /Call 2/);
});
test('an unclear question gets two suggestions that Boo can answer', () => {
  for (const s of closest('trades swap who')) assert.notEqual(ask('gia', s), 'none', s);
  assert.ok(closest('who trade position').length <= 2);
});
test('the result of a try is counted, and a question about it is answered', () => {
  assert.equal(ask('yunie', "it didn't work"), 'bad');
  assert.match(ask('yunie', 'first call didnt work, what now'), /switch|[ABC] Site/);
});
test('a new round starts when the clock goes back, and a missing place is said', () => {
  const first = hear(d, 'haven', fresh('attack'), 'three B 25 seconds in');
  assert.equal(first.now.stand.B, 3);
  const late = hear(d, 'haven', hear(d, 'haven', fresh('attack'), '3 at A, 70 seconds in').now, '2 at C, 15 seconds in');
  assert.deepEqual(late.now.stand, { C: 2 });
});
test('a player who does not lead the first call watches what comes to the site they hold', () => {
  for (const j of o.jobs) {
    const w = myPage(d, usual, o, j.player, live)?.watch;
    if (w && w.call === 0) assert.ok(w.we.includes(j.post!) && / at [ABC] /.test(w.title));
  }
  assert.equal(o.jobs.length, d.lineup[CLOUD9_GC].length);
});
