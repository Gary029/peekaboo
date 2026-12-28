import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { GROUP, hear } from '../src/listen.ts';
import { fresh, likely, nowLikely, tell, type Now } from '../src/live-logic.ts';
import { findHabits, nice } from '../src/cards.ts';
import { abilityKind } from '../src/ability-kinds.ts';
import { siteIn } from '../src/sites.ts';
import { joinDo, joinLead, jobsFor, JOB_WORDS, LEAD_WORDS, lastTime, NO_CALL, OURS, ourFive, pickCalls, seenSoFar, splitDo, splitLead, WE } from '../src/match-plan.ts';
import { mapOrder, practicePlan, scrims } from '../src/practice-plan.ts';
import { castOf, script } from '../src/training.ts';
import { didBetter, type Answer } from '../src/answers.ts';
import { worth } from '../src/usual.ts';
import {
  countAlive,
  countLooks,
  countSigns,
  letterOf,
  meetings,
  statesOf,
  type LiveData,
  type LiveRound
} from './live.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d: MapData = read('map'),
  live: LiveData = read('live'),
  usual: UsualData = read('usual'),
  spike = read('spike'),
  id = (n: string) => Object.keys(d.teams).find((t) => d.teams[t] === n)!;
const teams = Object.keys(d.teams).filter((t) => t !== CLOUD9_GC),
  maps = Object.keys(d.maps).filter((m) => !m.includes('-before-')),
  pairs = teams.flatMap((t) => maps.map((m) => [t, m] as const));
const round = (uses: [number, string, string][], site: string | null, plant: number | null): LiveRound => ({
  game: 'g',
  date: '',
  team: 'T',
  map: 'm',
  site,
  plant,
  end: 60,
  uses: uses.map(([t, key, letter]) => ({ t, key, letter }))
});
const say = (words: string[], map = 'haven', start: Now = fresh('attack')) => words.reduce((n, w) => hear(
  d,
  map,
  n,
  w
).now, start);

test('signs count different abilities, stop before the plant, and keep rounds without a plant', () => {
  const r = round([[5, 'a|x', 'A'], [6, 'a|x', 'A'], [9, 'b|y', 'A'], [33, 'c|z', 'B'], [44, 'd|z', 'B']], 'A', 40);
  assert.deepEqual(
    statesOf(r, ['A', 'B']),
    ['10', '20', '21'],
    'the same ability twice is one, and nothing counts after the plant'
  );
  assert.deepEqual(statesOf(r, ['A', 'B'], 15), ['10', '20']);
  assert.deepEqual(
    countSigns([r, round([[5, 'a|x', 'A']], null, null)], ['A', 'B']),
    { 10: { A: 1, '-': 1 }, 20: { A: 1 }, 21: { A: 1 } }
  );
  assert.deepEqual([
    letterOf('A Lobby', ['A', 'B']),
    letterOf('Attacker spawn', ['A', 'B']),
    letterOf('Mid Top', ['A', 'B'])
  ], ['A', null, null]);
  const looks = countLooks([r], ['A', 'B']);
  assert.deepEqual(
    [looks[15], looks[35], looks[45]],
    [{ 20: { A: 1 } }, { 21: { A: 1 } }, {}],
    'after the plant there is nothing to ask'
  );
  assert.equal(
    nowLikely({ 15: { 10: { A: 90, B: 10 } }, 25: { 10: { A: 60, B: 40 } } }, '10', ['A', 'B'], null)!.at,
    25,
    'no time given: the careful one'
  );
  assert.equal(likely({ 20: { '-': 9 } }, '20', ['A', 'B']), null);
});
const kill = (t: number, victim: string, victimTeam: string) => ({ t, victim, victimTeam });
const game = (x: object) => ({
  game: 'g',
  session: '1',
  date: '2026-01-01',
  map: 'm',
  round: 1,
  attack: { team: 'A' },
  defend: { team: 'D' },
  winner: 'A',
  end: 60,
  plant: { t: 30 },
  casts: [],
  kills: [kill(10, 'd1', 'D'), kill(35, 'a1', 'A')], ...x
}) as never;
test('players alive are counted from the attackers, before and after the plant, once a round', () => {
  assert.deepEqual(
    countAlive([game({})]),
    { before: { '5v5': [1, 1], '5v4': [1, 1] }, after: { '5v4': [1, 1], '4v4': [1, 1] } }
  );
});
test('past games are scored from our side', () => {
  const [m] = meetings([
    game({}),
    game({ winner: 'D' }),
    game({ attack: { team: 'D' }, defend: { team: 'A' }, winner: 'A' })
  ], 'A', 'D');
  assert.deepEqual([m.us, m.them, m.attack, m.defend], [2, 1, [1, 2], [1, 1]]);
});
test('Boo understands how a coach talks', () => {
  assert.deepEqual(
    say(['they\'re attacking', 'a smoke near A thirty seconds in', 'another ability on A']),
    {
      ...fresh('attack'),
      t: 30,
      near: { A: 2 },
      site: 'A',
      seen: [{ letter: 'A', t: 30, n: 1, sure: true }, { letter: 'A', t: 30, n: 1, sure: true }]
    }
  );
  const one = say(['we lost one at A', 'they lost one at B', 'we lost one']);
  assert.deepEqual([one.ours, one.theirs, one.us, one.them], [{ A: 1 }, { B: 1 }, 3, 4], 'the place of a kill is kept');
  assert.deepEqual(say(['we lost one at garage']).ours, {});
  assert.equal(say(['two abilities near A', 'two abilities near A']).near.A, 2, 'said twice is still two');
  assert.equal(say(['two abilities near bee']).near.B, 2);
  assert.deepEqual([
    say(['five against four']).us,
    say(['five against four']).them,
    say(['we lost one', 'we got two']).them
  ], [5, 4, 3]);
  assert.equal(say(['1:10 left']).t, 30);
  assert.equal(say(['one minute left']).t, 40);
  assert.equal(say(['spike is down on see']).plant, 'C');
  assert.equal(say(['they planted']).plant, '?');
  assert.deepEqual(say(['two abilities near A', 'new round']), fresh('attack'));
  assert.equal(say(['we attack']).side, 'defend');
  assert.equal(say(['a smoke on B']).near.B, 1);
  assert.equal(say(['a smoke on B']).near.A, undefined);
  assert.equal(d.maps.haven.places[say(['a haunt at garage']).place!].name, 'Garage');
  assert.deepEqual(say(['a haunt at garage']).near, {}, 'a place between sites is not counted');
  assert.equal(say(['a wall at see long']).near.C, 1);
  const none = hear(d, 'haven', fresh('attack'), 'hello there my friend');
  assert.deepEqual([none.heard, none.ask], [[], false]);
  assert.deepEqual(say(['no smoke near A']).near, {}, 'no means no');
  assert.equal(hear(d, 'haven', fresh('defend'), 'what do they have at B').now.site, 'B');
});
test('Boo hears a plant however a coach says it, and never a plant that did not happen', () => {
  for (const s of ['they planted C, 3v4', 'planted C', 'they\'ve planted at C', 'spike\'s down C', 'C plant', 'bomb down see',
    'they stuck it on C', 'they planted at C long', 'no smoke, they planted C']) assert.equal(say([s]).plant, 'C', s);
  const both = say(['they planted C, 3v4']);
  assert.deepEqual([both.us, both.them], [3, 4]);
  for (const s of ['not planted', 'no plant yet', 'they haven\'t planted', 'they didnt plant', 'where do they plant',
    'the spike is at B']) assert.equal(say([s]).plant, null, s);
  assert.equal(say(['they planted C', 'not planted']).plant, null, 'a mistake can be taken back');
  assert.equal(say(['we planted B']).side, 'defend', 'when we plant, they defend');
  const after = hear(d, 'haven', fresh('attack'), 'what do they do after the plant');
  assert.deepEqual([after.now.plant, after.about?.plant], [null, '?'], 'a question changes nothing');
});
test('Boo hears a rush, abilities as verbs, and who is left', () => {
  for (const s of ['they rush B', 'they\'re rushing B', 'fast B', 'they rotate to B', 'B split', 'three B', 'three rush B']) assert.deepEqual(
    say([s]).stand, { B: s.startsWith('three') ? 3 : 4 }, s);
  assert.deepEqual(say(['they\'re all going A']).stand, { A: 5 });
  assert.deepEqual(say(['they take A main']).stand, { A: 4 });
  assert.ok(hear(d, 'haven', fresh('attack'), 'they rush B').heard.includes('No number, so I count 4'), 'the page says what was filled in');
  assert.equal(hear(d, 'haven', fresh('attack'), 'they rush B').guess, 'B');
  assert.equal(hear(d, 'haven', fresh('attack'), 'three rush B').guess, undefined);
  for (const x of ['only two', 'no, two', 'two', 'just two of them']) assert.deepEqual(say(['they rush B', x]).stand, { B: 2 }, x);
  assert.deepEqual(say(['only two']).stand, {}, 'without a site there is nothing to correct');
  assert.equal(GROUP, read('rush-check').fast5.median, 'the number comes from the match data');
  for (const s of ['we rush B', 'take a look', 'they take a long time', 'they go a bit slower', 'are they going A']) assert.deepEqual(
    say([s]).stand, {}, s);
  for (const s of ['they smoked A', 'viper toxic screen on A', 'they flashed A']) assert.equal(say([s]).near.A, 1, s);
  for (const s of ['we smoked A', 'our smoke on A']) assert.deepEqual(say([s]).near, {}, s);
  assert.equal(say(['they have four left']).them, 4);
  assert.equal(say(['three left on their side']).them, 3);
  assert.equal(say(['we lost gia']).us, 4);
  assert.equal(say(['I\'m dead']).us, 4);
});
test('site letters that a speech tool wrote as other words are put back', () => {
  for (const [wrote, meant] of [['They rush being.', 'they rush B'], ['They planted C3V4.', 'they planted C, 3v4'],
    ['They planted seed.', 'they planted C'], ['3 out of 8', 'three at A'], ['for a B.', 'four at B']]) {
    const [x, y] = [say([wrote]), say([meant])];
    assert.deepEqual([x.stand, x.plant, x.us, x.them], [y.stand, y.plant, y.us, y.them], wrote);
  }
  for (const s of ['I will be there', 'to be fair', 'we see them', 'what a day']) {
    const h = hear(d, 'haven', fresh('attack'), s);
    assert.deepEqual([h.now.stand, h.now.near, h.now.plant], [{}, {}, null], s);
  }
});
test('the page says that the odds are from all teams, for every opponent', () => {
  for (const [team, map] of pairs) {
    const a = tell({ data: d, live, spike, team, map, sites: usual[`${team}|${map}`]?.sites }, { ...fresh('attack'), t: 25, near: { A: 2 } });
    if (/%/.test(a.say)) assert.ok(a.facts.some((f) => f.startsWith('These odds are from all teams')), `${team} ${map}`);
  }
  const c = read('team-odds-check');
  assert.ok(c.gain[0] <= 0 && c.matches > 100, 'if their own rounds do help one day, Boo should use them');
});
test('every answer is honest and readable for every opponent, map and state', () => {
  for (const [team, map] of pairs) for (const side of ['attack', 'defend'] as const) for (const more of [
    {},
    { near: { A: 2 } as Record<string, number> },
    { near: { B: 3 }, t: 40 },
    { us: 4 },
    { plant: 'A', them: 3 },
    { site: 'A' }
  ]) {
    const a = tell({ data: d, live, spike, team, map }, { ...fresh(side), ...more }),
      all = [a.say, ...a.facts].join(' ');
    assert.doesNotMatch(all, /NaN|undefined|null|Infinity|\bwill\b/);
    assert.ok(a.say.length > 5 && a.say.length < 220, a.say);
  }
  const src = { data: d, live, spike, team: id('FlyQuest Red'), map: 'pearl' },
    two = tell(src, { ...fresh('attack'), near: { A: 2 }, t: 26 }),
    row = live.signs.pearl['25']['20'];
  assert.ok(two.clear && two.say.startsWith(`Likely A, ${Math.round((100 * row.A) / (row.A + (row.B ?? 0)))}%`));
  assert.match(tell(src, { ...fresh('attack'), near: { A: 1, B: 1 } }).say, /Still open|Likely/);
  const [n, won] = live.alive.before['5v4'], ours = tell(src, { ...fresh('defend'), them: 4 });
  assert.ok(ours.facts.some((f) => f.includes(`${Math.round((100 * won) / n)}%`)), 'we attack with five against four');
});
test('a plan has at most three calls, says who leads, and gives every player a short job', () => {
  let known = 0;
  for (const [team, map] of pairs) {
    const five = ourFive(d, live, map),
      calls = pickCalls(d, usual, live, team, map, five),
      jobs = jobsFor(d, live, team, map, calls, five);
    known += Number(calls.length > 0);
    assert.ok(calls.length <= 3);
    assert.equal(jobs.length, 5);
    for (const c of calls) {
      assert.ok(c.title.length <= 80 && c.detail.length <= 400);
      const [we, no] = splitDo(c.detail);
      assert.ok(we && (no || c.habit.startsWith('plan|')), c.detail);
      assert.ok(five.some((p) => c.detail.startsWith(p.name)), c.detail);
      assert.doesNotMatch(`${c.title} ${c.detail}`, /undefined|\d+ of \d+/, 'no match data is saved in a plan');
    }
    for (const j of jobs) assert.ok(j.text.split(' ').length < 100 && !/undefined/.test(j.text));
    lastTime(live, team, map);
  }
  assert.ok(known >= 20, `${known}`);
  assert.deepEqual(splitDo(joinDo('go', 'wait')), ['go', 'wait']);
  assert.deepEqual(splitDo('go'), ['go', '']);
});
test('there is a call for each side when we know one, and a sure thing is planned from the start', () => {
  for (const [team, map] of pairs) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five),
      attack = calls.filter((c) => /\(they attack\)|on attack$/.test(c.title)).length;
    const known = [...findHabits(d, team, map), ...seenSoFar(d, live, team, map), ...usual[`${team}|${map}`]?.people ?? []];
    if (known.some((x) => x.side === 'attack')) assert.ok(attack > 0, `${team} ${map} attack`);
    if (known.some((x) => x.side === 'defend')) assert.ok(attack < calls.length, `${team} ${map} defence`);
  }
  const team = id('FlyQuest Red'), five = ourFive(d, live, 'haven'), calls = pickCalls(d, usual, live, team, 'haven', five, read('look-back').last);
  assert.match(calls.find((c) => c.title.includes('Alarmbot from B Site'))!.detail, /Look at B Site first\. Alarmbot there\? Shoot it .* Then go to C Site together\. Jazzyk1ns sometimes starts there\./);
  assert.ok(calls.some((c) => c.title.includes('(they attack)')));
});
test('every job says an action, and somebody trades each leader', () => {
  for (const [team, map] of pairs) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five),
      jobs = jobsFor(d, live, team, map, calls, five);
    for (const j of jobs) {
      const [attack, defence, ...more] = j.text.split('\n');
      assert.ok(attack.startsWith('On attack') && defence.startsWith('On defence') && !more.length, j.text);
      for (const l of [attack, defence]) {
        assert.ok(l.split(' ').length <= (/you lead/i.test(l) ? LEAD_WORDS : JOB_WORDS), l);
        assert.ok(l.includes(`, ${NO_CALL}: `) || /^On \w+, (lead )?call \d(?: \([^)]+\))?: \S+ /.test(l), l);
      }
    }
    // Each leader hears who trades them, and that player hears it too.
    for (const j of jobs) for (const l of j.text.split('\n')) {
      const t = l.match(/(\S+) trades you\.$/)?.[1];
      if (t) assert.ok(jobs.find((x) => x.name === t)!.text.split('\n').some((x) => x.slice(0, 9) === l.slice(0, 9)
        && x.includes(`Trade ${j.name}.`)), `${l} / ${t}`);
    }
  }
});
test('changing who leads never gives a player an ability of another agent', () => {
  const all = [...new Set(d.abilities.map((r) => r[5]))].filter((a) => abilityKind(a) !== 'other');
  for (const [team, map] of pairs) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five);
    for (const lead of five) {
      const moved = calls.map((c) => ({ ...c, detail: joinDo(joinLead(lead, splitLead(five, splitDo(c.detail)[0])[1]), splitDo(c.detail)[1]) }));
      for (const j of jobsFor(d, live, team, map, moved, five)) for (const a of all) if (new RegExp(`(?:use|Use|with|Keep) ${nice(a)}\\b`).test(j.text)) {
        assert.ok(d.abilities.some((r) => r[0] === CLOUD9_GC && r[4] === j.agent && r[5].replace('nebula-dissipate', 'nebula') === a.replace('nebula-dissipate', 'nebula')), `${j.name} ${j.agent}: ${a}`);
      }
    }
  }
});
test('a call on attack names a site, two calls name two sites, and everybody has a place on defence', () => {
  for (const [team, map] of pairs) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five), jobs = jobsFor(d, live, team, map, calls, five),
      sites = d.maps[map].places.filter((p) => p.kind === 'site').map((p) => p.name),
      to = calls.filter((c) => !/\(they attack\)|on attack$/.test(c.title)).map((c) => siteIn(splitDo(c.detail)[0]));
    for (const c of calls) assert.match(splitLead(five, splitDo(c.detail)[0])[1], OURS, 'the page knows its own first version');
    assert.ok(to.every((s) => s && sites.includes(s)));
    assert.equal(new Set(to).size, Math.min(to.length, sites.length), `${team} ${map}: ${to}`);
    for (const s of sites) assert.ok(jobs.some((j) => j.post === s), `${map} ${s} is empty`);
  }
});
test('a player who leads two calls reads about both', () => {
  for (const [team, map] of pairs) {
    const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five);
    for (const lead of five) {
      const all = calls.map((c) => ({ ...c, detail: joinDo(joinLead(lead, splitLead(five, splitDo(c.detail)[0])[1]), splitDo(c.detail)[1]) })),
        job = jobsFor(d, live, team, map, all, five).find((j) => j.player === lead.player)!.text;
      const lines = all.flatMap((c, i) => (c.title.trim() && !/\(they attack\)|on attack$/.test(c.title) ? [i + 1] : []));
      for (const n of lines) assert.match(job, new RegExp(`call ${n}\\b`, 'i'), `${team} ${map} ${lead.name}`);
    }
  }
});
test('a coach who names players gives them that job, as written', () => {
  const team = id('FlyQuest Red'), five = ourFive(d, live, 'haven'), [c] = pickCalls(d, usual, live, team, 'haven', five),
    own = { ...c, detail: joinDo(joinLead(five[0], 'marceline opens B and gia smokes Heaven.'), 'wait') },
    job = (n: string) => jobsFor(d, live, team, 'haven', [own], five).find((j) => j.name === n)!.text.split('\n')[0];
  assert.match(job('gia'), /: gia smokes Heaven\.$/);
  assert.match(job('marceline'), /: marceline opens B\.$/);
  assert.match(job('leelee'), /at B Site/);
});
test('rewriting a call keeps its leader, and the leader keeps the job', () => {
  const team = id('FlyQuest Red'), five = ourFive(d, live, 'haven'), [c, ...more] = pickCalls(d, usual, live, team,
    'haven', five), [all, no] = splitDo(c.detail), [lead, we] = splitLead(five, all);
  assert.ok(lead && !we.includes('leads'));
  const own = { ...c, detail: joinDo(joinLead(lead, 'My own words.'), no) };
  assert.deepEqual(splitLead(five, splitDo(own.detail)[0]), [lead, 'My own words.']);
  const job = jobsFor(d, live, team, 'haven', [own, ...more], five).find((j) => j.player === lead.player)!;
  assert.match(job.text, /[Ll]ead/);
  const other = five.find((p) => p !== lead)!, moved = { ...own, detail: joinDo(joinLead(other, 'My own words.'), no) };
  assert.equal(splitLead(five, moved.detail)[0], other);
  assert.deepEqual(splitLead(five, 'Nobody leads here.'), [null, 'Nobody leads here.']);
  for (const [t, m] of pairs) {
    const ours = ourFive(d, live, m);
    for (const x of pickCalls(d, usual, live, t, m, ours)) assert.ok(splitLead(ours, splitDo(x.detail)[0])[1].length <= WE);
  }
});
test('a habit kind that came back more often weighs more, and one player gets at most two calls', () => {
  assert.ok(worth({ gap: 0.42 }) > worth({ gap: 0.42, kind: 'op' }));
  assert.ok(worth({ gap: 0.4 }, { date: '', n: 0, rounds: 12, back: false }) < worth({ gap: 0.3 }), 'missing last time');
  assert.ok(worth({ gap: 0.2, kind: 'stand' }) > worth({ gap: 0.3, kind: 'first' }));
  for (const [t, m] of pairs) {
    const names = pickCalls(d, usual, live, t, m, ourFive(d, live, m)).map((c) => c.title.split(':')[0]);
    if (new Set(names).size > 1) assert.ok(names.every((n) => names.filter((x) => x === n).length <= 2));
  }
});
test('an answer that did worse is not offered', () => {
  const a = (w: number, o: number): Answer => ({
    kind: 'timing', timing: 'before-15', with: { wins: w, rounds: 10 }, without: { wins: o, rounds: 10 }
  });
  assert.equal(didBetter(a(6, 4)), true);
  assert.equal(didBetter(a(4, 6)), false);
  assert.equal(didBetter(a(5, 5)), false);
});
test('the practice plan fills the hours, starts with the chosen map, and plays scrims after preparing', () => {
  const out = new Set(['split', 'pearl']);
  for (const t of teams) {
    const maps = mapOrder(d, live, t, out);
    for (const h of [1, 2, 4, 6, 10]) {
      const p = practicePlan(h, maps, maps[0]?.map ?? '', maps[0] ? pickCalls(d, usual, live, t, maps[0].map, ourFive(d, live, maps[0].map)) : []);
      assert.equal(p.length, h);
      assert.ok(p.every((x) => x.blocks.reduce((n, b) => n + b.minutes, 0) === 60));
      if (h === 1) assert.equal(scrims(p), 0); else assert.ok(scrims(p) >= 1);
    }
    if (maps.some((m) => !m.out)) assert.ok(!maps[0].out);
  }
  assert.deepEqual(practicePlan(2, [], '', []), []);
  for (const t of teams) {
    const maps = mapOrder(d, live, t, out);
    for (const m of maps) assert.equal(practicePlan(2, maps, m.map, [])[0].blocks[0].what, `Watch ${m.name}`, 'the chosen map comes first');
  }
});
test('training rounds repeat for the same number and use each move about as often as they did', () => {
  const t = id('FlyQuest Red'),
    sites = usual[`${t}|haven`].sites,
    run = (n: number) => script(d, live, sites, t, 'haven', 'defend', n);
  assert.deepEqual(run(4), run(4));
  assert.equal(run(1).site, null);
  const moves = live.moves[`${t}|haven|defend`],
    cast = castOf(moves),
    m = moves.filter((x) => cast.get(x.player) === x.agent).sort((a, b) => b.n / b.rounds - a.n / a.rounds)[0],
    N = 600;
  let n = 0;
  for (let i = 1; i <= N; i++) {
    const s = run(i);
    assert.ok(s.lines.length <= 8 && s.lines.every((l, k) => l.t >= 0 && (!k || s.lines[k - 1].t <= l.t)));
    n += Number(s.lines.some((l) => l.text
      === `${d.players[m.player]}: ${m.ability[0].toUpperCase()}${m.ability.slice(1).replaceAll(
        '-',
        ' '
      )} at ${d.maps.haven.places[m.place].name}`));
  }
  assert.ok(Math.abs(n / N - m.n / m.rounds) < 0.12, `${n / N} for ${m.n / m.rounds}`);
  const went = new Map<string, number>();
  for (let i = 1; i <= N; i++) {
    const s = script(d, live, sites, t, 'haven', 'attack', i).site!;
    went.set(s, (went.get(s) ?? 0) + 1);
  }
  const all = sites.reduce((x, s) => x + s.n, 0);
  for (const s of sites) assert.ok(Math.abs((went.get(s.what) ?? 0) / N - s.n / all) < 0.07, s.what);
});

test('lost rounds are not lost players, and four at a site say at least as much as three', () => {
  const now = hear(d, 'haven', fresh('attack'), 'we lost 3 rounds in a row').now;
  assert.deepEqual([now.us, now.them], [5, 5]);
  assert.equal(hear(d, 'haven', fresh('attack'), 'we lost 3').now.us, 2);
  assert.match(tell({ data: d, live, spike: null, team: '52324', map: 'haven', model: null, sites: [] }, hear(d, 'haven', fresh('attack'), 'four at B').now).say, /^Likely B, \d+%/);
});
