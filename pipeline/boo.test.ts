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
import { aboutPast, aboutPlan, hearPlayer, planAnswer, stays, waitsThere, type Orders } from '../src/player-side.ts';
import type { LiveData } from './live.ts';
import { useModel } from '../src/understand.ts';
import { careful, coversFor, onWay, wayOf, waysTo } from '../src/way-in.ts';
import { lossSay } from '../src/look-back-logic.ts';
import { starSay } from '../src/player-logic.ts';
import { lastNote } from '../src/usual.ts';
import { siteOfPlace } from '../src/sites.ts';
import { gameFact } from '../src/game-facts.ts';
import type { WaysFile } from './ways-types.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
useModel(read('boo-model'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike = read('spike'), ways: WaysFile = read('ways');
const team = Object.keys(d.teams).find((t) => d.teams[t] === 'FlyQuest Red')!, five = ourFive(d, live, 'haven'),
  calls = pickCalls(d, usual, live, team, 'haven', five, read('look-back').last), at = calls.map((_, i) => wayOf(d, ways, 'haven', calls, calls, i)), covers = coversFor(d, ways, usual[`${team}|haven`].people, team, 'haven', at, calls, five),
  o: Orders = { team, map: 'haven', calls, jobs: jobsFor(d, live, team, 'haven', calls, five, at.map((w) => w?.from ?? null), covers), covers, careful: at.map((w, i) => (w ? careful(d, live, ways, usual[`${team}|haven`].people, team, 'haven', w, calls[i].detail, covers[i], at.find((y, k) => y && k !== i)) : '')), ways: at.filter((w) => w !== null), foeWays: ways.foes[`${team}|haven`], people: usual[`${team}|haven`].people, sites: usual[`${team}|haven`].sites,
    star: starSay(d, team, read('players')), lossSay: lossSay(read('look-back').entries[`${team}|haven`], live.meetings[team], 'haven', 'Haven') };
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
  for (const key of new Set(Object.keys(live.moves).filter((k) => !k.startsWith(CLOUD9_GC) && !k.includes('-before-')).map((k) => k.split('|').slice(0, 2).join('|')))) {
    const [t, map] = key.split('|'), us = ourFive(d, live, map), c = pickCalls(d, usual, live, t, map, us, read('look-back').last), way = c.map((_, i) => wayOf(d, ways, map, c, c, i)), cov = coversFor(d, ways, usual[key]?.people ?? [], t, map, way, c, us),
      from: Orders = { team: t, map, calls: c, jobs: jobsFor(d, live, t, map, c, us, way.map((w) => w?.from ?? null), cov), covers: cov, ways: way.filter((w) => w !== null),
        onWays: way.map((w) => (w ? onWay(d, live, ways, t, map, w) : '')), careful: way.map((w, i) => (w ? careful(d, live, ways, usual[key]?.people ?? [], t, map, w, c[i].detail, cov[i], way.find((y, k) => y && k !== i)) : '')), foeWays: ways.foes[key], people: usual[key]?.people, sites: usual[key]?.sites };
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
test('the way in, the way they come and where they are early', () => {
  assert.match(ask('gia', 'which way do i go in on call 1'), /^Call 1: C Lobby, then C Long, onto C Site\. yunie goes in first/);
  assert.match(ask('gia', 'do we go through garage'), /^Not through Garage/);
  assert.match(ask('sarie', 'which way do they come'), /^At C Site most of them come in from C Long/);
  assert.match(ask('yunie', 'do they push garage'), /at Garage early in \d+ of \d+ defence rounds/);
  assert.match(ask('marceline', 'garage or sewer which one is safer for me'), /was emptier early/);
  assert.match(ask('marceline', 'i keep dying long A'), /Do not look there first/);
  assert.match(ask('yunie', "what's my job on attack"), /from C Long\..*Call 2/);
});
test('questions about our own round are not taken for theirs', () => {
  assert.match(ask('yunie', 'what do I do on pistol'), /^The plan has no special pistol job/);
  assert.match(ask('marceline', 'am i lurking'), /watches our back/);
  assert.match(ask('marceline', 'so do i fake or real go this time'), /^We really go/);
  assert.match(ask('sarie', 'do i drone or dart when we go A'), /^You play Cypher, so you have no/);
  assert.match(ask('gia', 'they rush C what do I smoke'), /^Dark cover on C Long/);
  assert.match(ask('leelee', 'where do they usually play on A'), /they defend/);
});
test('the moment of the round and the ability change the answer', () => {
  assert.match(ask('yunie', 'spike is down on A and im alive with leelee, where should we sit'), /^Hold two different angles/);
  assert.match(ask('sarie', 'we are 5 v 3 and spike planted by us, everyone hold or push them'), /the attackers won/);
  assert.match(ask('gia', "We're retaking C, where do you want my smokes?"), /Our idea for Dark cover: close the place/);
  assert.match(ask('yunie', 'which way am i going into C, long or garage'), /Not through Garage\. Call 1: C Lobby, then C Long/);
  assert.match(ask('marceline', 'What should I do with Overdrive if I get it on defence?'), /Overdrive\. Our idea: keep it for a retake/);
  assert.match(ask('leelee', 'do they leave B empty sometimes'), /on B Site in \d+ of \d+ defence rounds/);
  assert.match(ask('gia', 'where does thea like to stand'), /theia/);
  assert.match(ask('leelee', 'Who should I put 20 bucks on tomorrow?'), /^Nobody can know that/);
});
test('times and prices of the game', () => {
  assert.match(ask('yunie', 'how long does a defuse take'), /7 seconds/);
  assert.match(ask('yunie', 'when does the spike explode'), /45 seconds/);
  assert.match(gameFact(' how much is the op '), /4,700/);
  assert.match(gameFact(' how much do we get if we lose '), /1,900/);
  assert.match(gameFact(' how long is a round '), /100 seconds/);
  assert.match(gameFact(' what is the weather '), /^I know the main times/);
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
test('while watching, a question about our plan goes to the plan and a report stays a report', () => {
  const heard = (s: string) => hear(d, 'haven', fresh('attack'), s).heard;
  for (const s of ['should I buy an op this round', 'why are we going C and not A', 'who trades me on call 2', 'what is my job on defence?', 'call 1 got stopped, what now', 'what do we do if they rush A',
    'How often does Jazzyk1ns put Alarmbot at B?', 'where do I stand after the plant', 'why C site and not A site?', 'what if C site is full?', 'how many smokes for c execute']) assert.ok(aboutPlan(o, s, heard(s)), s);
  for (const s of ['four at A, 20 seconds in', 'three at A, what should we do', 'they rush B what now', 'we lost one at A', 'I hear two at A', 'where next', 'should we rotate to B', 'they planted B, three against four',
    'what do they have at B?', 'we are on attack', 'C is full', 'they stack C, what now']) assert.ok(!aboutPlan(o, s, heard(s)), s);
  const say = (s: string, who = '') => { const a = planAnswer(d, live, o, s, o.jobs.find((j) => j.name === who)?.player ?? '', spike); return a?.kind === 'answer' ? a.say : a?.kind; };
  assert.match(say('what is my job?', 'yunie')!, /^On attack, lead call 1/);
  assert.match(say('I am leelee, what is my job?')!, /Prowler/);
  assert.match(say('what is my job?')!, /^Which player are you\?/);
});
test('plan B is not B Site, and "no one" is nobody', () => {
  assert.equal(letterOfText(slang(' what is plan b if c is stacked ')), 'C');
  assert.equal(letterOfText(slang(' what is plan b ')), null);
  assert.match(slang(' no one at c '), /nobody/);
});
test('the way into a call says what waits there', () => {
  const say = (map: string, site: string, from: string) => {
    const w = waysTo(d, ways, map, site).find((x) => x.from === from)!;
    return careful(d, live, ways, usual[`52324|${map}`].people, '52324', map, { ...w, call: 1, chosen: false }, '');
  };
  assert.match(say('haven', 'A Site', 'A Long'), /One of them was at A Long early in \d+ of \d+ rounds\. edith .*Operator.*A Long.*None of us has a smoke or a flash for A Long/);
  // Also for a way that only a coach chooses.
  assert.match(say('haven', 'C Site', 'Garage'), /Toxic screen at Garage.*Turret at Garage/);
});
test('basic questions about them get an answer about them', () => {
  assert.match(ask('gia', 'What do they do on defence?'), /^On defence, expect .*Early, one of them was at/);
  assert.match(ask('gia', 'What do they do on attack?'), /^On attack, expect .*They planted at/);
  assert.match(ask('gia', 'What is their first move on defense?'), /^Early on defence/);
  assert.match(ask('gia', 'What do I do if I am the last one alive?'), /^You are alone/);
  assert.match(ask('gia', 'What should I be careful of at A Long?'), /Recon bolt.*early.*A Long.*Operator/i);
  assert.match(ask('gia', 'What do they do after they plant?'), /^We do not count/);
  assert.match(ask('gia', 'What do I do when they hit A and I am on C?'), /^Stay at C Site until .* at A Site/);
});
test('a hidden small count is never told as zero', () => {
  for (const key of Object.keys(ways.foes)) {
    const [t, map] = key.split('|');
    if (map.includes('-before-') || !d.maps[map]) continue;
    for (const site of d.maps[map].places.filter((p) => p.kind === 'site')) for (const w of waysTo(d, ways, map, site.name)) {
      assert.doesNotMatch(careful(d, live, ways, usual[key]?.people ?? [], t, map, { ...w, call: 0, chosen: false }, ''), /\b0 of \d+ rounds/, `${key} ${w.from}`);
    }
  }
});
test('Boo gives my own part of one call, not the whole call', () => {
  assert.match(ask('gia', 'What is my job on call 1?'), /^Call 1, you: smoke/);
  assert.match(ask('marceline', 'whats my job on call 2'), /^Call 2, you lead: go in first/);
});
test('Boo says first what it does not count or know', () => {
  assert.match(ask('leelee', 'evv dart comes when usually'), /^We count where they use it, not when\./);
  assert.match(ask('gia', 'does melya push early?'), /^We do not count who of them pushes\./);
  assert.match(ask('marceline', 'coach said fake A then C whats my part'), /^I do not know what your coach said/);
});
test('Boo knows my ultimate, where an ability goes, and what to do with no abilities left', () => {
  assert.match(ask('yunie', 'When do I use my ultimate?'), /Run it back/);
  assert.match(ask('sarie', 'Where do my trips go on defence?'), /^On defence, at C Site: on C Long/);
  assert.match(ask('gia', "three of them walk onto B and it's just me"), /^You (?:are|hold B Site) alone/);
  assert.match(ask('gia', 'I have no abilities left. What now?'), /^Our idea without abilities/);
  assert.match(ask('gia', 'which site do they attack most'), /^We have too few of their attacks here/, 'only rounds of the five players of today count');
});
test('a dangerous place is given to one of us by name, and the job says the same', () => {
  for (const key of new Set(Object.keys(live.moves).map((k) => k.split('|').slice(0, 2).join('|')))) {
    const [t, map] = key.split('|');
    if (t === CLOUD9_GC || map.includes('-before-')) continue;
    const us = ourFive(d, live, map), c = pickCalls(d, usual, live, t, map, us, read('look-back').last), way = c.map((_, i) => wayOf(d, ways, map, c, c, i)),
      cov = coversFor(d, ways, usual[key]?.people ?? [], t, map, way, c, us), jobs = jobsFor(d, live, t, map, c, us, way.map((w) => w?.from ?? null), cov);
    way.forEach((w, i) => {
      if (!w) return;
      const say = careful(d, live, ways, usual[key]?.people ?? [], t, map, w, c[i].detail, cov[i], way.find((y, k) => y && k !== i));
      assert.doesNotMatch(say, /Smoke or flash/, key);
      if (/One of them was at|holds the Operator/.test(say)) assert.ok(cov[i].some((x) => x.place === w.from), `${key} call ${i + 1}: ${say}`);
      for (const x of cov[i]) {
        const job = jobs.find((j) => j.player === x.player)!.text.split('\n')[0];
        assert.ok(job.includes(x.ability) && job.includes(x.place), `${key} call ${i + 1}, ${x.name}: ${job}`);
      }
    });
  }
});
test('names, bans and a count in the question get their own answer', () => {
  assert.match(ask('', 'im breach when do i flash'), /^Nobody of us plays Breach in this plan/);
  assert.match(ask('yunie', 'im breach when do i flash'), /^The plan has you on Phoenix, not Breach/);
  assert.match(ask('gia', 'what does gia do on call 1?'), /smoke C Site with Dark cover/);
  assert.match(ask('yunie', 'how often does edith hold the operator?'), /\d+ of \d+ rounds/);
  assert.match(ask('', 'what should we ban?'), /^We do not say which map to ban/);
  assert.match(ask('', 'who goes first on call 2?'), /marceline goes in first at A Site.*call 2/, 'the example on the Talk to Boo screen');
});
test('a small difference between sites is no warning, and the reason says how they guard our first site', () => {
  assert.doesNotMatch(o.careful![0], /most often/, 'C 72% and A 65% are nearly the same');
  assert.match(ask('yunie', 'why do we start at C'), /they guard it more than others: one defender or nobody early in \d+% of \d+ rounds, other teams \d+%/);
  assert.match(ask('marceline', 'Who flashes for me on call 2?'), /yunie uses Curveball at A Long before you go in/);
  assert.match(ask('yunie', 'What is my job on call 2?'), /[Uu]se Curveball at A Long before marceline goes in/);
});

test('a question about one call is about that call', () => {
  for (const who of ['', 'marceline']) assert.match(ask(who, 'when should we switch to call 2'), /^Switch to call 2, A Site, when C Site is full/);
  assert.match(ask('yunie', 'what if call 1 fails'), /^Then switch\. Go to A Site, that is call 2/);
  assert.match(ask('', 'I play Neon, what do I do on call 2?'), /^Call 2, you lead: go in first at A Site/);
  assert.match(ask('yunie', 'where do I throw my curveball'), /^Call 2: use Curveball at A Long before marceline goes in/);
  assert.equal(ask('', 'Who trades yunie on the first call?'), 'On call 1, marceline trades yunie.');
  assert.equal(ask('yunie', 'Who trades yunie on the first call?'), 'On call 1, marceline trades you.');
  assert.match(ask('leelee', 'whats my job in the second call'), /^Call 2, you: use Prowler at A Site before marceline goes in/, 'never "the same" without the call before it');
  assert.match(ask('', "remind me of leelee's role on the A Site call"), /^leelee \(Fade\), call 2: use Prowler at A Site/);
  assert.equal(ask('marceline', 'ok so second call im first in right'), 'Yes, you go first on call 2, at A Site.');
  assert.match(ask('yunie', 'am i first on call 2'), /^No\. marceline goes first/);
  assert.match(ask('leelee', 'whats the backup if A gets shut down'), /^Then switch\. Go to C Site/);
  assert.match(ask('leelee', 'why arent we going B ever'), /^B Site is not in the plan/);
  assert.equal(ask('yunie', 'do we wait for the toxic screen on call 2'), 'Toxic screen usually stands alone. sarie watches Garage while the others go.', 'the wall stands at another place');
  assert.match(ask('yunie', 'why do we start at C'), /^Why C Site first: attackers who went in together won \d+% here, \d+% at A Site/);
  assert.match(ask('yunie', 'should we play A or C?'), /^C Site first\. A Site when/);
});

test('our hit is an attack, and defence by its name is defence', () => {
  assert.match(ask('gia', 'where do i smoke for a C hit'), /^Call 1: smoke C Site with Dark cover/);
  assert.match(ask('gia', 'they hit C where do i smoke'), /^Dark cover on C Long, because most of them come in there/);
  assert.match(ask('gia', 'where do i smoke for a b hit'), /^The plan does not go to B Site/);
  assert.match(ask('marceline', 'where do i go on defense'), /^On defence you hold A Site with leelee/);
  assert.match(ask('marceline', 'where do i go on attack'), /^On attack, call 1/);
});

test('Boo uses what the other screens know', () => {
  assert.match(ask('yunie', 'who is their best player'), /^Their top player is melya\./);
  assert.doesNotMatch(ask('yunie', 'who is our best player'), /melya/);
  assert.match(ask('yunie', 'who do i gotta watch out for'), /^Their top player is melya/);
  assert.match(ask('', 'did jazzy stop using the operator'), /^Jazzyk1ns does not stand out with the Operator/);
  assert.match(ask('yunie', 'what did we do wrong last time'), /^We lost 9 to 13 on Haven, 20 July\. What we did wrong, we do not count\./);
  assert.match(ask('', 'does edith still use the operator'), /but not in their last match/);
  assert.match(ask('marceline', 'should i op'), /costs 4,700 credits/);
  assert.doesNotMatch(ask('yunie', 'do they play an op'), /4,700/);
});

test('a hidden count is never called "not in their last match"', () => {
  const last = (n: number | null, back: boolean) => ({ last: { date: '2026-07-20', n, rounds: 12, back } });
  assert.equal(lastNote(last(0, false)), ', but not in their last match');
  assert.equal(lastNote(last(null, false)), ', but less in their last match');
  assert.equal(lastNote(last(null, true)), '');
  assert.equal(lastNote({}), '');
});

test('a smoke or flash is only for our way in or the site we go to', () => {
  for (const key of Object.keys(usual)) {
    const [t, map] = key.split('|');
    if (t === CLOUD9_GC || !d.maps[map] || map.includes('-before-') || !live.moves[`${key}|defend`]) continue;
    const us = ourFive(d, live, map), c = pickCalls(d, usual, live, t, map, us, read('look-back').last), way = c.map((_, i) => wayOf(d, ways, map, c, c, i));
    // Every way that a coach can choose, not only the first one.
    way.forEach((w, i) => w && waysTo(d, ways, map, w.site).forEach((x) => { const at = way.map((y, k) => (k === i ? { ...x, call: i, chosen: true } : y));
      coversFor(d, ways, usual[key].people, t, map, at, c, us)[i].forEach((y) => assert.ok(x.names.includes(y.place)
        || siteOfPlace(d, map, d.maps[map].places.findIndex((p) => p.name === y.place)) === x.site, `${key} call ${i + 1}: ${y.place} for ${x.site}`)); }));
  }
});

test('an agent or a role gets the job of our player on it, never the job of somebody else', () => {
  assert.match(ask('yunie', 'what do i do on omen'), /^gia \(Omen\): .* In this plan you are on Phoenix\.$/);
  assert.match(ask('yunie', 'im on sova what do i do'), /^Nobody of ours plays Sova in this plan\. The plan has you on Phoenix/);
  assert.match(ask('yunie', 'what should the initiator do on attack'), /^leelee \(Fade\): On attack/);
  assert.match(ask('yunie', 'controller smokes where on attack haven'), /^gia \(Omen\): On attack/);
  assert.match(ask('yunie', 'what comp are we running'), /^Our five in this plan: yunie on Phoenix/);
  assert.equal(ask('sarie', 'sarie job pls'), 'job');
  assert.equal(ask('yunie', 'what do i do on phoenix'), 'job');
  // About them, or about an agent of theirs: not our jobs.
  for (const s of ['what does their controller do', 'how do i play against omen', 'where do they put the recon on haven']) assert.doesNotMatch(ask('yunie', s), /leelee|gia|On attack, lead/, s);
});
test('why C and not A gets a reason, and where they stand names the sites too', () => {
  for (const s of ['why are we going C and not A', 'why C over A', 'why not A']) assert.match(ask('yunie', s), /^We start at C Site: .*\d+% there, \d+% at A Site \(all teams\)\. .*A Site is call 2/, s);
  assert.match(ask('yunie', 'why not B'), /^B Site is not in the plan/);
  assert.match(ask('yunie', 'where do they stand most on defence'), /most often at C Site \(\d+ of \d+ rounds\), A Long/);
});

test('Boo keeps us and them apart, and says what nobody counted', () => {
  assert.match(ask('yunie', 'who has the operator and where do they hold it?'), /^edith sometimes holds the Operator/);
  assert.match(ask('', 'who opps on their team'), /^edith sometimes holds the Operator/);
  assert.match(ask('yunie', 'when should we save the op'), /^The plan gives nobody of us an Operator/);
  assert.match(ask('yunie', 'who plays sentinel for us and where do they hold'), /^sarie \(Cypher\)/);
  assert.match(ask('', 'whats their record on haven'), /^We do not count their wins and losses/);
  assert.match(ask('yunie', 'what is our record against them'), /we lost 9 to 13/);
  assert.match(ask('', 'whos their igl'), /^We do not know who makes the calls for them/);
  assert.match(ask('gia', 'What is the plan on defence?'), /^Call 3\./);
  assert.match(ask('gia', 'what do i do on defence'), /^On defence, call 3: hold B Site/);
});

test('the plan answers before any odds: who goes first, where to flash, when at the latest, who is next', () => {
  assert.match(ask('yunie', 'Who goes in first at A?'), /^marceline goes in first at A Site from A Long, on call 2\. Before that: your Curveball/);
  assert.match(ask('yunie', 'Where do I flash on A?'), /^Call 2: use Curveball at A Long, just before marceline goes in\.$/);
  assert.match(ask('sarie', 'Where do I flash on A?'), /^You have no flash on Cypher/);
  assert.match(ask('yunie', 'When do we go at the latest?'), /^Call 1: go to C Site with 50 seconds left.*Call 2: switch to A Site with 35 seconds left/);
  assert.match(ask('yunie', 'marceline died, who goes first now?'), /^On call 2 at A Site, you go in first then/);
  assert.match(ask('gia', 'if yunie dies who goes first'), /^On call 1 at C Site, marceline goes in first then, because marceline trades yunie/);
  assert.match(ask('gia', 'sarie is dead, who goes in first now'), /so that stays\. yunie goes in first on call 1\./);
  assert.match(ask('yunie', 'They rush garage, what do I do?'), /^Garage leads to B Site and C Site\. You hold C Site with sarie/);
  assert.match(ask('leelee', 'They rush garage, what do I do?'), /gia holds B Site.*Stay at A Site until/);
  assert.match(ask('sarie', 'Post plant on A, where do I stand?'), /You stay at Garage and say who comes back/);
  assert.match(ask('yunie', 'Which site do they attack most?'), /too few of their attacks.*They planted at C Site 21 times/);
  for (const q of ['Who goes in first at A?', 'Where do I flash on A?', 'marceline died, who goes first now?', 'Post plant on A, where do I stand?', 'When do we go at the latest?']) assert.ok(aboutPlan(o, q, hear(d, 'haven', fresh('attack'), q).heard), q);
  for (const q of ['they planted A', 'three at A, who goes', 'four at A, 20 seconds in']) assert.ok(!aboutPlan(o, q, hear(d, 'haven', fresh('attack'), q).heard), q);
});
test('a player who watches a place alone has one job on that call, and reads what waits there', () => {
  const sarie = o.jobs.find((j) => j.name === 'sarie')!.player;
  assert.equal(stays(o, sarie, 1), 'Garage');
  assert.equal(stays(o, sarie, 0), null);
  for (const j of o.jobs) if (j.player !== sarie) assert.equal(stays(o, j.player, 1), null, j.name);
  assert.match(waitsThere(d, live, o, 'Garage'), /^Look for Jazzyk1ns's Turret there first: \d+ of \d+ rounds\.$/);
  assert.equal(waitsThere(d, live, o, 'Attacker spawn'), '');
});
