// Every call must answer the habit it names, with a limit that ability really has, and never against another habit we know.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { findHabits, nice } from '../src/cards.ts';
import { anywhere, counterOf, opening } from '../src/counters.ts';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { callFor, jobsFor, OURS, ourFive, pickCalls, splitDo, splitLead, weAttack } from '../src/match-plan.ts';
import { lookProof } from '../src/site-choice.ts';
import { siteIn, siteOfPlace } from '../src/sites.ts';
import type { LiveData } from './live.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), last = read('look-back').last;
const maps = Object.keys(d.maps).filter((m) => !m.includes('-before-')),
  pairs = Object.keys(d.teams).filter((t) => t !== CLOUD9_GC).flatMap((t) => maps.map((m) => [t, m] as const));

test('a call about an ability uses the limit of that ability', () => {
  let n = 0;
  for (const [team, map] of pairs) for (const h of findHabits(d, team, map)) {
    const five = ourFive(d, live, map), [, we] = splitLead(five, splitDo(callFor(d, h, five, undefined, { live, usual }).detail)[0]), c = counterOf(h.ability);
    assert.match(we, OURS);
    assert.ok(c, `${h.ability} needs a line in counters.ts`);
    n++;
    if (c.seconds && c.how !== 'once' && !(h.side === 'attack' && c.how === 'hidden')) assert.match(we, new RegExp(`\\b${c.seconds} seconds`), we);
    if (h.side === 'attack') continue;
    assert.ok(we.includes(nice(h.ability)), we);
    // The first call uses the habit up where it is, and finishes on another site.
    if (!anywhere(h.ability)) assert.notEqual(siteIn(we), siteOfPlace(d, map, h.place), we);
    if (c.how === 'break') assert.match(we, /Shoot it/);
  }
  assert.ok(n > 15, `${n}`);
});
test('only a turret is shot from far away: every other trap shows up close, or not before it starts', () => {
  for (const a of ['alarmbot', 'trapwire', 'spycam', 'trademark']) assert.match(opening(a, nice(a), 'B Site', 'A Site').join(' '), /up close/, a);
  for (const a of ['razorvine', 'nanoswarm']) assert.match(opening(a, nice(a), 'B Site', 'A Site').join(' '), /only when it starts/, a);
  assert.match(opening('turret', 'Turret', 'B Site', 'A Site').join(' '), /far away/);
});
test('nobody watches our back with an ability that tells nothing', () => {
  for (const [team, map] of pairs) { const five = ourFive(d, live, map);
    for (const j of jobsFor(d, live, team, map, pickCalls(d, usual, live, team, map, five, last), five)) assert.doesNotMatch(j.text, /watch our back with (?:Razorvine|Nanoswarm|Shear)/); }
});
test('a wall or a smoke is never shot, and an unknown ability gets no made-up limit', () => {
  for (const a of ['toxic-screen', 'dark-cover', 'poison-cloud']) assert.doesNotMatch(opening(a, nice(a), 'B Site', 'A Site').join(' '), /[Ss]hoot/);
  assert.equal(counterOf('something-new'), null);
  assert.doesNotMatch(opening('something-new', 'Something', 'B Site', 'A Site').join(' '), /\d/);
});
test('a call that goes to the place of a known player says so', () => {
  let told = 0;
  for (const [team, map] of pairs) for (const c of pickCalls(d, usual, live, team, map, ourFive(d, live, map), last)) {
    const site = weAttack(c.title) && siteIn(splitDo(c.detail)[0]);
    for (const p of usual[`${team}|${map}`]?.people ?? []) if (site && p.kind === 'stand' && p.side === 'defend' && p.what === site && !p.last?.now) {
      assert.ok(c.detail.includes(d.players[p.player]), `${team} ${map}: ${c.detail}`);
      told++;
    }
  }
  assert.ok(told > 0);
});
test('results after a plant are not in a plan: they did not come back in later matches', () => {
  for (const [team, map] of pairs) for (const c of pickCalls(d, usual, live, team, map, ourFive(d, live, map), last))
    assert.doesNotMatch(c.detail, /retake|win it back|after a plant/i);
});
test('the reason to look first comes from enough rounds', () => {
  assert.match(lookProof(live), /attackers won \d\d% when nothing was set up there, and \d\d% with two or more/);
  assert.equal(lookProof(null), '');
});
