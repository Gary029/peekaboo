// Messy questions, as players type them, and what the trained model makes of them (27 December 2026).
import { letterOfText, slang } from '../src/slang.ts';
import { explained } from '../src/ability-facts.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { NO_BUTTON, TOPICS, type Topic } from '../src/boo-topics.ts';
import { hear } from '../src/listen.ts';
import { fresh } from '../src/live-logic.ts';
import { jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { myPage } from '../src/my-page.ts';
import { aboutPast, hearPlayer, type Orders } from '../src/player-side.ts';
import type { LiveData } from './live.ts';
import { useModel } from '../src/understand.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
useModel(read('boo-model'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike = read('spike');
const team = Object.keys(d.teams).find((t) => d.teams[t] === 'FlyQuest Red')!, five = ourFive(d, live, 'haven'),
  calls = pickCalls(d, usual, live, team, 'haven', five, read('look-back').last),
  o: Orders = { team, map: 'haven', calls, jobs: jobsFor(d, live, team, 'haven', calls, five), people: usual[`${team}|haven`].people, sites: usual[`${team}|haven`].sites };
const ask = (name: string, s: string) => {
  const a = hearPlayer(d, live, o, s, o.jobs.find((j) => j.name === name)?.player ?? '', spike);
  return a.kind === 'answer' ? a.say : a.kind;
};

test('short and messy questions are about my own place', () => {
  assert.match(ask('yunie', 'yo on def where am i'), /^On defence you hold C Site with sarie/);
  assert.match(ask('gia', 'def site?'), /^On defence you hold B Site alone/);
  assert.match(ask('sarie', 'whats my atk role'), /^On attack/);
  assert.match(ask('sarie', 'yunie with me on site or nah'), /^yunie is at C Site with you on defence/);
  assert.match(ask('sarie', 'who trades me on B'), /^You hold C Site, not B Site/);
  assert.match(ask('marceline', 'who has C'), /yunie and sarie hold C Site/);
});
test('Boo says so when nobody told it', () => {
  assert.match(ask('yunie', 'is jazzyk ulting rn'), /not the live game/);
  assert.match(ask('marceline', 'is melya lurking right now'), /not the live game/);
  assert.match(ask('gia', 'i messed up that last round what did i do wrong'), /^That happens to everyone/);
  assert.match(ask('leelee', 'what are they gonna do next round'), /^Nobody can know that\. They planted/);
  for (const s of ['what did their coach tell them', 'what agents will they pick next map']) assert.match(ask('sarie', s), /^I do not know that/, s);
  assert.match(ask('marceline', 'the coach gave 5 calls whats the fifth'), /^The plan has \d calls, not more/);
});
test('questions about them use their numbers', () => {
  assert.match(ask('gia', 'their omen likes which site w smokes'), /theia's Dark cover/);
  assert.match(ask('gia', 'wich site they plant fastest'), /^Fastest at [ABC] Site: half of their plants there came in the first \d+ seconds/);
  assert.match(ask('sarie', 'who is their sentinel its cypher too right'), /^Their sentinel: Jazzyk1ns \(mostly Killjoy here\)/);
  assert.match(ask('gia', 'whats the second call'), /Call 2/);
});
test('an unclear question gets at most two buttons, and Boo can answer each of them', () => {
  for (const [topic, q] of Object.entries(TOPICS)) if (!NO_BUTTON.has(topic as Topic)) assert.notEqual(ask('gia', q), 'none', q);
  for (const s of ['swap thing maybe', 'banana pancakes', 'what about that one there']) {
    const a = hearPlayer(d, live, o, s, o.jobs[0].player, spike);
    if (a.kind === 'none') assert.ok((a.near ?? []).length <= 2, s);
  }
});
test('no topic fails for any player, opponent or map', () => {
  for (const key of Object.keys(live.moves).filter((k) => !k.startsWith(CLOUD9_GC) && !k.includes('-before-'))) {
    const [t, map] = key.split('|'), us = ourFive(d, live, map), c = pickCalls(d, usual, live, t, map, us, read('look-back').last),
      from: Orders = { team: t, map, calls: c, jobs: jobsFor(d, live, t, map, c, us), people: usual[key]?.people, sites: usual[key]?.sites };
    for (const j of from.jobs) for (const q of Object.values(TOPICS)) {
      const a = hearPlayer(d, live, from, q, j.player, spike);
      if (a.kind !== 'answer') continue;
      assert.ok(a.say.length > 8 && a.say.length < 700, `${key} ${q}: ${a.say}`);
      assert.doesNotMatch(a.say, /undefined|NaN|null|\[object|\$\{/, `${key} ${q}: ${a.say}`);
    }
  }
});
test('two questions in one sentence get two answers', () => {
  const a = ask('marceline', 'who trades me and where do they plant');
  assert.match(a, /leelee trades you/);
  assert.match(a, /They planted at/);
});
test('without the model the buttons still work', () => {
  useModel(null);
  const a = hearPlayer(d, live, o, 'who is supposed to trade me', o.jobs[0].player, spike);
  assert.equal(a.kind, 'none');
  assert.equal((a as { near?: string[] }).near?.length, 2);
  for (const q of (a as { near: string[] }).near) assert.notEqual(ask('yunie', q), 'none');
  useModel(read('boo-model'));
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
test('the newer questions get their own answer', () => {
  assert.match(ask('gia', 'how long does my smoke last'), /about 15 seconds/);
  assert.match(ask('leelee', 'what does seize do'), /Seize holds/);
  assert.match(ask('yunie', 'what if I see the alarmbot'), /^Call \d/);
  assert.match(ask('yunie', 'who goes in with me'), /^On attack/);
  assert.match(ask('yunie', 'did we beat them last time'), /we (?:won|lost|drew) \d+ to \d+/);
  assert.match(ask('marceline', 'what is plan b'), /call 2/);
  assert.match(ask('sarie', 'do they push through smoke'), /do not count that/);
  assert.match(ask('yunie', 'why do we start with this call'), /starts from a habit/);
});
test('every ability that Boo explains is a real one', () => {
  const real = new Set(d.abilities.map((r) => r[5]));
  for (const a of explained) assert.ok(real.has(a) || ['nebula', 'high-tide', 'cove'].includes(a), a);
});
test('a question about past rounds is not taken for a report of this round', () => {
  assert.ok(aboutPast('Where do they attack most?', ['They attack']));
  assert.ok(!aboutPast('they attack A, where next', ['They attack']));
  assert.ok(!aboutPast('three at A, where do they go', ['They attack', '3 at A']));
});
test('plan B is not B Site, and "no one" is nobody', () => {
  assert.equal(letterOfText(slang(' what is plan b if c is stacked ')), 'C');
  assert.equal(letterOfText(slang(' what is plan b ')), null);
  assert.match(slang(' no one at c '), /nobody/);
});
