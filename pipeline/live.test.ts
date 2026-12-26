import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { hear } from '../src/listen.ts';
import { fresh, likely, nowLikely, tell, type Now } from '../src/live-logic.ts';
import { joinDo, jobsFor, lastTime, ourFive, pickCalls, splitDo } from '../src/match-plan.ts';
import { mapOrder, practicePlan, scrims } from '../src/practice-plan.ts';
import { castOf, script } from '../src/training.ts';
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
      assert.ok(we && no);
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
test('the practice plan fills the hours, starts with a map in the pool, and plays scrims after preparing', () => {
  const out = new Set(['split', 'pearl']);
  for (const t of teams) {
    const maps = mapOrder(d, live, t, out);
    for (const h of [1, 2, 4, 6, 10]) {
      const p = practicePlan(h, maps, maps[0]?.map ?? '', 3);
      assert.equal(p.length, h);
      assert.ok(p.every((x) => x.blocks.reduce((n, b) => n + b.minutes, 0) === 60));
      if (h === 1) assert.equal(scrims(p), 0); else assert.ok(scrims(p) >= 1);
    }
    if (maps.some((m) => !m.out)) assert.ok(!maps[0].out);
  }
  assert.deepEqual(practicePlan(2, [], '', 0), []);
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
