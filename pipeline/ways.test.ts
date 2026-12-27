// The ways into each site: the counts, and the way that a call shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { LiveData } from './live.ts';
import type { WaysFile } from './ways-types.ts';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import type { LookBackFile } from '../src/look-back-logic.ts';
import { JOB_WORDS, jobsFor, LEAD_WORDS, ourFive, pickCalls, words } from '../src/match-plan.ts';
import { siteWhy } from '../src/site-choice.ts';
import { siteOfPlace } from '../src/sites.ts';
import { careful, coversFor, isWayCard, siteOfCall, wayCard, wayOf, waysTo, wayText } from '../src/way-in.ts';
import { readPlan } from '../server/src/plan.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8')),
  d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), ways: WaysFile = read('ways'), last = (read('look-back') as LookBackFile).last;
const plans = Object.keys(live.moves).map((k) => k.split('|')).filter(([t, m, s]) => s === 'attack' && t !== CLOUD9_GC && m in d.maps && !m.includes('-before-') && usual[`${t}|${m}`]);

test('every site of every map has a usual way, and it ends at a place beside that site', () => {
  for (const [key, s] of Object.entries(ways.sites)) {
    const [map, site] = key.split('|');
    assert.ok(s.ways.length >= 1 && s.rounds >= 50, key);
    assert.ok(s.ways[0].share >= 0.5, `${key}: no clear usual way`);
    for (const w of s.ways) assert.ok(w.line.length === w.steps.length + 1 && w.n >= 20, key);
    assert.ok(waysTo(d, ways, map, site).every((w) => !/ Site$| spawn$/.test(w.from)), key);
  }
});
test('small numbers are not in the file', () => {
  for (const f of Object.values(ways.foes)) {
    assert.ok(f.early.places.every(([, n]) => n >= 5));
    assert.ok(Object.values(f.come).every((c) => c.rounds >= 5 && c.ways.every(([, n]) => n >= 5)));
  }
});
test('every attack call that we write has a way in, the first player hears it, and the jobs stay short', () => {
  assert.ok(plans.length > 20);
  for (const [team, map] of plans) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last), at = calls.map((_, i) => wayOf(d, ways, map, calls, calls, i)),
      jobs = jobsFor(d, live, team, map, calls, five, at.map((w) => w?.from ?? null), coversFor(d, ways, usual[`${team}|${map}`]?.people ?? [], team, map, at, calls, five));
    calls.forEach((c, i) => assert.equal(!!at[i], !!siteOfCall(c), `${team} ${map} call ${i + 1}: ${c.detail}`));
    const first = at.find((w) => w);
    if (first) assert.ok(jobs.some((j) => j.text.includes(` from ${first.from}`)), `${team} ${map}\n${jobs.map((j) => j.text).join('\n')}`);
    for (const j of jobs) for (const l of j.text.split('\n')) assert.ok(words(l) <= (/lead/.test(l) ? LEAD_WORDS : JOB_WORDS), `${team} ${map}: ${l}`);
  }
});
test('a call waits for a wall or smoke only when it stands at the site we go to, and the card says less than the details', () => {
  for (const [team, map] of plans) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last), at = calls.map((_, i) => wayOf(d, ways, map, calls, calls, i)),
      people = usual[`${team}|${map}`].people, covers = coversFor(d, ways, people, team, map, at, calls, five);
    calls.forEach((c, i) => {
      const site = siteOfCall(c), from = d.maps[map].places.findIndex((p) => c.title.includes(` from ${p.name} (`)), w = at[i];
      if (site && from >= 0 && /Wait out/.test(c.detail)) assert.equal(siteOfPlace(d, map, from), site, `${team} ${map}: ${c.detail}`);
      if (!w) return;
      const say = (short: boolean) => careful(d, live, ways, people, team, map, w, c.detail, covers[i], at.find((x, k) => x && k !== i), short);
      assert.equal(!say(true), !say(false), 'both or neither');
      assert.doesNotMatch(say(true), /\d+ of \d+/, 'the counts are behind Why this call');
    });
    const first = calls.find((c) => siteOfCall(c));
    if (first) assert.match(siteWhy(d, live, map, siteOfCall(first)!), /\d+% here, \d+% at [A-C] Site/, `${team} ${map}: a reason for the first site`);
  }
});

test('the coach can choose another way or none, and it is saved with the plan', () => {
  const calls = [{ kind: 'stop' as const, title: 'x (they defend)', detail: 'Go to C Site. Trade at once.', habit: '' }], all = waysTo(d, ways, 'haven', 'C Site');
  assert.equal(wayOf(d, ways, 'haven', calls, calls, 0)?.from, all[0].from);
  const other = wayCard(d, 'haven', 0, 'C Site', all[1].place), saved = readPlan({ title: 'Test', cards: [...calls, other] }).cards as typeof calls;
  assert.equal(wayOf(d, ways, 'haven', calls, saved, 0)?.from, all[1].from);
  assert.ok(isWayCard(saved[1], 0));
  assert.equal(wayOf(d, ways, 'haven', calls, [...calls, wayCard(d, 'haven', 0, 'C Site', null)], 0), null);
  // The call moved to another site: the old way does not fit any more.
  const moved = [{ ...calls[0], detail: 'Go to A Site. Trade at once.' }];
  assert.equal(wayOf(d, ways, 'haven', moved, [...moved, other], 0)?.site, 'A Site');
});
test("a coach's own words get no way from us", () => {
  const calls = [{ kind: 'stop' as const, title: 'mine (they defend)', detail: 'gia smokes Garage and we hit C through it.', habit: '' }];
  assert.equal(wayOf(d, ways, 'haven', calls, calls, 0), null);
});
test('the words name places in order', () => assert.equal(wayText({ names: ['C Lobby', 'C Cubby'], site: 'C Site' }), 'C Lobby, then C Cubby, onto C Site'));
test('two agents of one player are never expected together, and every switch has its time', () => {
  let named = 0;
  for (const [team, map] of plans) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last), at = calls.map((_, i) => wayOf(d, ways, map, calls, calls, i)), people = usual[`${team}|${map}`].people,
      covers = coversFor(d, ways, people, team, map, at, calls, five), rounds = (p: string) => Object.entries(d.playerRounds).filter(([k]) => k.startsWith(`${team}|${map}|defend|${p}|`)).map(([, [n]]) => n);
    calls.forEach((c, i) => {
      if (/after they stop us there twice/.test(c.detail)) assert.match(c.detail, /Switch with 35 seconds left\./, `${team} ${map}`);
      const says = `${c.detail} ${at[i] ? careful(d, live, ways, people, team, map, at[i]!, c.detail, covers[i], null, true) : ''}`;
      named += says.match(/If \S+ is on /g)?.length ?? 0;
      for (const [, who] of says.matchAll(/[Ee]xpect (\S+)'s /g)) {
        const p = (d.lineup[team] ?? []).find((x) => d.players[x] === who), n = p ? rounds(p) : [];
        if (n.length > 1) assert.ok(Math.max(...n) > 0.75 * n.reduce((a, b) => a + b, 0), `${team} ${map}: ${who} played more than one agent here`);
      }
      if (/may have the Operator/.test(says) && people.some((p) => p.kind === 'op' && p.side === 'defend' && p.last?.n === 0 && says.includes(`${d.players[p.player]} may have`))) assert.match(says, /may have the Operator at [^.]+, but not in their last match/);
    });
  }
  assert.ok(named > 5);
});
