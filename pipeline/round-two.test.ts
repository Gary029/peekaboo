// What five new reviewers found in the second round on 29 December 2026, so that it stays fixed. Each test says what went wrong before.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { hear } from '../src/listen.ts';
import { fresh, type Now } from '../src/live-logic.ts';
import { castOf, habitParts, holdOf, jobsFor, ourFive, pickCalls, splitDo, weAttack } from '../src/match-plan.ts';
import { hearPlayer, type Orders } from '../src/player-side.ts';
import { unplayed, type CallRun } from '../src/round.ts';
import { siteIn } from '../src/sites.ts';
import { afterTry, script } from '../src/training.ts';
import { laterMoves, laterText } from '../src/later.ts';
import { clockDue, isReport, signOf } from '../src/plan-signs.ts';
import { useModel } from '../src/understand.ts';
import { coversFor, wayOf } from '../src/way-in.ts';
import type { LiveData } from './live.ts';
import type { WaysFile } from './ways-types.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
useModel(read('boo-model'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike = read('spike'), ways: WaysFile = read('ways'), last = read('look-back').last,
  pairs = Object.keys(usual).map((k) => k.split('|')).filter(([t, m]) => t !== CLOUD9_GC && d.teams[t] && d.maps[m]);
function plan(team: string, map: string): Orders {
  const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last), at = calls.map((_, i) => wayOf(d, ways, map, calls, calls, i)),
    people = usual[`${team}|${map}`]?.people ?? [], covers = coversFor(d, ways, people, team, map, at, calls, five);
  return { team, map, calls, jobs: jobsFor(d, live, team, map, calls, five, at.map((w) => w?.from ?? null), covers), covers, ways: at.filter((w) => w !== null), foeWays: ways.foes[`${team}|${map}`] ?? null, people } as Orders;
}
const of = (name: string, map: string) => plan(Object.keys(d.teams).find((t) => d.teams[t] === name)!, map),
  ask = (o: Orders, name: string, s: string, board?: Orders['board']) => { const a = hearPlayer(d, live, { ...o, board }, s, o.jobs.find((j) => j.name === name)?.player ?? '', spike); return a.kind === 'answer' ? a.say : a.kind; },
  after = (map: string, side: 'attack' | 'defend', ...said: string[]) => said.reduce<Now>((n, s) => hear(d, map, n, s).now, fresh(side));
const fly = of('FlyQuest Red', 'haven'), sen = of('SEN Otters', 'pearl');

test('no plan has two calls that can never both come: one player with two agents, or one agent with two players', () => {
  for (const [t, m] of pairs) {
    const l = plan(t, m).calls.map((c) => habitParts(c.habit)).filter((x) => x !== null);
    for (const a of l) for (const b of l) assert.equal(a.player === b.player, a.agent === b.agent, `${t} ${m}`);
  }
});
test('every call for our attack names a site', () => {
  for (const [t, m] of pairs) for (const c of plan(t, m).calls) if (c.title && weAttack(c.title)) assert.ok(siteIn(splitDo(c.detail)[0]), `${t} ${m}: ${c.detail}`);
});
test('who watches the other site throws nothing on our way in', () => {
  for (const [t, m] of pairs) { const o = plan(t, m);
    o.calls.forEach((c, i) => o.covers?.[i]?.forEach((x) => assert.ok(!c.detail.includes(`${x.name} watches `), `${t} ${m}: ${c.detail}`))); }
});
test('Boo reads "the same" in full, for the call they ask about', () => {
  assert.match(ask(fly, 'gia', 'where do i smoke on call 2'), /^Call 2: smoke A Site/);
  assert.match(ask(sen, 'marceline', 'who do i trade on call 2'), /trade yunie/i);
  assert.match(ask(sen, 'marceline', 'who does marceline trade'), /yunie/);
});
test('Boo answers with the most used ability too, not only with where a player starts', () => assert.match(ask(fly, 'sarie', 'what does Jazzyk1ns do'), /Alarmbot at B Site/));
test('"help or hold?" looks at what was told in this round', () => {
  assert.match(ask(sen, 'marceline', 'help or hold?', { side: 'attack', stand: { A: 4 } }), /^Yes, go to A Site/);
  assert.match(ask(fly, 'marceline', '3 c now', { side: 'defend', stand: {} }), /^C Site is full\. Go to A Site/);
  assert.match(ask(sen, 'gia', '3 on b, 1 min left'), /^B Site is full\..*On defence/, 'before a round we do not know the side, so both');
});
test('the clock counts down, as in the game', () => {
  assert.equal(after('haven', 'attack', 'three at C, 0:35 on the clock').t, 65);
  assert.equal(after('haven', 'attack', '0:50', '30 secs').t, 70);
  assert.equal(after('haven', 'attack', 'three at C 20 seconds in').t, 20);
  assert.equal(after('haven', 'attack', '60s left', '3 on b 15s in').t, 15);
});
test('short reports are counted', () => {
  assert.deepEqual(after('haven', 'attack', '3 a, spike too').stand, { A: 3 });
  assert.deepEqual(after('haven', 'attack', '3 a, spike too', 'wait spike is b').stand, { B: 3 });
  assert.deepEqual(after('lotus', 'attack', 'a has 3').stand, { A: 3 });
  assert.deepEqual(after('pearl', 'attack', '3 of em b main').stand, { B: 3 });
  const n = after('pearl', 'attack', 'got one, 4v5 wait no 5v4 us');
  assert.deepEqual([n.us, n.them], [5, 4]);
  assert.equal(after('haven', 'attack', 'they planted b 1 left').them, 1);
});
test('a job in own words still names its site', () => {
  for (const w of ['hold', 'play', 'anchor', 'stay at']) assert.equal(holdOf(`On attack, call 1: go to A Site.\nOn defence, call 3: ${w} B Site.`), 'B Site');
});
test('practice says which own words it does not play', () => {
  const run = { look: null, peek: null, watcher: null } as CallRun;
  assert.deepEqual(unplayed('leelee and sarie stay at B Site. The others go to C Site together.', run), ['who stays behind']);
  assert.deepEqual(unplayed('Go to C Site together.', run), []);
});
test('the script holds the habit that we train against, also a start or the Operator', () => {
  for (const [t, m] of pairs) { const o = plan(t, m), calls = o.calls.map((c) => c.habit ?? '');
    for (const h of calls) { const l = h.split('|'); if (l[0] !== 'usual' || (l[3] !== 'op' && l[3] !== 'stand')) continue;
      const has = Array.from({ length: 60 }, (_, i) => script(d, live, usual[`${t}|${m}`]?.sites ?? [], t, m, l[4] as 'attack', i + 1, { calls, people: o.people! })).some((s) => s.lines.some((x) => x.player === l[5] && /: (?:Operator|Start here)/.test(x.text)));
      assert.ok(has, `${t} ${m}: ${h}`); } }
});

// Found in the blind scoring round that followed.
test('an agent of theirs that dies is counted, and "as sarie" says who asks', () => {
  const n = after('haven', 'defend', 'their jett is dead');
  assert.deepEqual([n.us, n.them], [5, 4]);
  assert.match(ask(sen, '', 'What do I do on call 1 as sarie?'), /^Call 1, you: /);
  assert.match(ask(sen, '', 'Where do I stand on defence as yunie?'), /^On defence you hold /);
});
test('a habit that two of their players showed on one agent names both', () => {
  const c = of(':3', 'lotus').calls.find((x) => /Haunt/.test(x.title));
  if (c) assert.match(c.detail, /Kestrel or LunaFox, whoever is on Fade/);
});
test('a rewritten call about a teammate is the leader\'s to say, not to do', () => {
  const five = ourFive(d, live, 'haven'), team = fly.team, calls = pickCalls(d, usual, live, team, 'haven', five, last).map((c, i) => (i ? c : { ...c, detail: c.detail.replace(/leads\. .*$/s, 'leads. gia smokes B first as a fake. Then go to C Site.') })),
    lead = five.find((p) => calls[0].detail.startsWith(p.name))!, job = jobsFor(d, live, team, 'haven', calls, five, calls.map(() => null), calls.map(() => [])).find((j) => j.player === lead.player)!;
  if (lead.name !== 'gia') assert.match(job.text, /say it to the team: gia smokes B first as a fake\./);
});

// From the reviewers who said what keeps the app under 8.
test('a number beside a site letter is a count, and a question about the past is no report', () => {
  assert.deepEqual(after('haven', 'attack', '3 A at 1:20').stand, { A: 3 });
  assert.equal(after('haven', 'attack', '3 A at 1:20').t, 20);
  assert.deepEqual(after('haven', 'attack', 'b 3').stand, { B: 3 });
  const n = after('pearl', 'attack', 'How sure are you about the Turret at B Hall?');
  assert.deepEqual([n.near, n.stand], [{}, {}]);
});
test('"my site" is our defence, and "who do I watch" says what My page says', () => {
  assert.match(ask(fly, 'yunie', 'what if they stack my site'), /^You hold C Site/);
  assert.match(ask(fly, 'yunie', 'who do I watch first'), /^Jazzyk1ns: Alarmbot from B Site, when they defend\. You lead\./);
  assert.match(ask(fly, 'yunie', 'what util do I use first on attack'), /Curveball at A Long/);
});
test('a plan keeps one line-up: nothing about a player on another agent than the one in a call', () => {
  for (const [t, m] of pairs) { const o = plan(t, m), cast = castOf(o.calls);
    for (const c of o.calls) for (const [p, agent] of cast) for (const x of o.people ?? []) if (x.player === p && x.agent !== agent && x.kind === 'op')
      assert.ok(!c.detail.includes(`${d.players[p]} often holds the Operator`) && !c.detail.includes(`${d.players[p]} sometimes holds the Operator`) || habitParts(c.habit)?.player === p, `${t} ${m}: ${c.detail}`); }
  assert.doesNotMatch(sen.calls[0].detail, /battison often holds the Operator/);
});
test('after a try the player learns what the script showed and which line was right', () => {
  const calls = fly.calls.map((c) => c.habit ?? ''), s = script(d, live, usual[`${fly.team}|haven`].sites, fly.team, 'haven', 'defend', 1, { calls, people: fly.people! }), l = afterTry(d, 'haven', s, fly.calls, 'defend');
  assert.match(l[0], /^The script had: /);
  assert.ok(l.slice(1).every((x) => /^Call \d: .+ (came, so the call was right|did not come\.)/.test(x)) && l.length >= 2, l.join(' | '));
});
test('with no name chosen, Boo never says "you" for a teammate\'s trade', () => assert.doesNotMatch(ask(fly, '', 'who trades gia'), /\byou trade\b/));
test('a call can say what they do later in a round, only where we counted it five times or more', () => {
  let some = 0;
  for (const [t, m] of pairs) for (const side of ['attack', 'defend'] as const) { const l = laterMoves(live, t, m, side);
    for (const x of l) assert.ok(x.t[1] >= 20 && x.n >= 5 && x.rounds >= 10 && x.n / x.rounds >= 0.25, `${t} ${m}`);
    if (l.length) { some++; assert.match(laterText(d, live, t, m, side, null), /^(?:Often|Sometimes) .+, between [01]:\d\d and [01]:\d\d on the clock \(\d+ of \d+ rounds\)\.$/); } }
  assert.ok(some > 5 && some < 40, String(some));
});
test('a report of the very thing a call waits for names that call', () => {
  const sign = (o: Orders, side: 'attack' | 'defend', s: string) => signOf(d, { ...o, board: { side, stand: {} } }, s);
  assert.match(sign(fly, 'defend', 'alarmbot at b site')!, /^That is the sign of call 1, yunie leads: Look at B Site first\./);
  assert.match(sign(fly, 'defend', 'no alarmbot at b')!, /^That is the "if not" of call 1: say "no Alarmbot"/);
  assert.match(sign(fly, 'defend', 'viper wall garage')!, /^That is the sign of call 2, marceline leads/);
  assert.match(sign(fly, 'attack', 'alarmbot at c lobby')!, /^That is the sign of call 3, sarie leads/);
  assert.equal(sign(fly, 'attack', 'alarmbot at b site'), null, 'their defence habit is no sign while they attack');
  assert.equal(sign(fly, 'defend', 'where is the alarmbot?'), null, 'a question is no report');
  assert.match(sign(sen, 'defend', 'oasis has the operator at b screen')!, /^That is the sign of call 1/);
  assert.match(sign(sen, 'defend', 'turret at b hall')!, /^That is the sign of call 2/);
});
test('a count with a place and a clock is still a count for the plan when they defend', () => {
  assert.match(ask(fly, 'yunie', 'three at c long 1:15', { side: 'defend', stand: {} }), /^C Site is full\. Go to A Site, that is call 2/);
  assert.match(ask(fly, 'yunie', 'two of them at a', { side: 'defend', stand: {} }), /^2 at A Site is not full/);
});
test('what Boo read as a report of the round is no question for the plan', () => {
  assert.ok(isReport('no wait 2 c not 3', ['2 of them near C']));
  assert.ok(isReport('flash b main', ['1 ability near B']));
  assert.ok(!isReport('marceline died, who goes first now', ['4 of us, 5 of them']), 'a question still goes to the plan');
  assert.ok(!isReport('hello', []));
});
test('Boo says once when the clock reaches the time a call names', () => {
  assert.match(clockDue(fly, 40, 55), /^45 seconds left\. Call 1 says go to C Site now at the latest\.$/);
  assert.match(clockDue(fly, 55, 70), /^30 seconds left\. Call 2 says switch to A Site by now\.$/);
  assert.equal(clockDue(fly, 70, 80), '', 'not said a second time');
  assert.equal(clockDue(fly, null, 20), '', 'too early');
});
