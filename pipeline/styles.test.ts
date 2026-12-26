import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { countMixes, mixOf, mixText, typeAnswer, typeOf } from '../src/agent-types.ts';
import { factOf, labelsOf, PLAYER_LABELS } from '../src/style-labels.ts';
import { marksOf, styles, type Mark, type Style } from './styles.ts';
import type { Round } from './types.ts';

const read = (n: string) => JSON.parse(readFileSync(new URL(`../public/results/${n}.json`, import.meta.url), 'utf8'));
test('every agent in the results has a type, and an unknown agent has none', () => {
  const d = read('map');
  for (const k of Object.keys(d.agentRounds)) assert.ok(typeOf(k.split('|')[3]), k);
  assert.equal(typeOf('someone-new'), null);
  assert.equal(mixOf(['jett', 'someone-new']), null);
});
test('a mix is counted by type and compared with other teams', () => {
  const two = ['jett', 'raze', 'sova', 'omen', 'cypher'], one = ['jett', 'skye', 'sova', 'omen', 'cypher'];
  assert.equal(mixText(mixOf(two)!), '2 Duelists, 1 Initiator, 1 Controller, 1 Sentinel');
  const m = countMixes([two, two, one], Array.from({ length: 20 }, () => one));
  assert.deepEqual([m.mixes[0], m.matches, m.mean[0], m.others[0]], [[[2, 1, 1, 1], 2], 3, 1.67, 1]);
  assert.match(typeAnswer(m, 'Alpha')!, /more Duelists/);
  assert.equal(typeAnswer(countMixes([two], [one]), 'Alpha'), null);
  for (const u of Object.values(read('usual')) as {
    types: { mixes: [number[], number][]; matches: number };
    matches: number
  }[]) {
    assert.equal(u.types.matches, u.matches);
    assert.equal(u.types.mixes.reduce((n, x) => n + x[1], 0), u.matches);
  }
});
const five = (t: string) => new Map(['1', '2', '3', '4', '5'].map((n) => [t + n, `agent${n}`]));
const round = (o: Partial<Round> = {}): Round => {
  const side = (team: string) => ({
    team,
    name: team,
    loadout: 0,
    agents: []
  });
  return {
    series: 's',
    session: 1,
    game: 'g',
    map: 'm',
    date: '2030',
    round: 1,
    attack: side('A'),
    defend: side('B'),
    winner: 'A',
    winType: null,
    plant: null,
    end: 60,
    kills: [],
    casts: [],
    operator: [], ...o
  };
};
test('one round becomes the right marks, a round without a kill counts, and late uses do not count', () => {
  const kill = (t: number, killer: string, victim: string) => ({
      t,
      killer,
      killerTeam: killer[0],
      victim,
      victimTeam: victim[0],
      at: null,
      from: null
    }),
    cast = (t: number, player: string, ability: string) => ({
      t,
      player,
      team: player[0],
      agent: 'x',
      ability,
      x: 0,
      y: 0
    });
  const m = marksOf(round({
    kills: [kill(10, 'A1', 'B1'), kill(20, 'B2', 'A2'), kill(70, 'A1', 'B2')],
    casts: [cast(-5, 'A1', 'q'), cast(5, 'A1', 'q'), cast(30, 'A1', 'e'), cast(65, 'A1', 'c')],
    operator: [{ t: 0, team: 'B', player: 'B3', agent: 'x', x: 0, y: 0 }]
  }), five);
  const of = (metric: string, who: string) => [...m.players, ...m.teams].find((x) => x.metric === metric && x.who
    === who)!;
  assert.deepEqual(['A1', 'B1', 'B2'].map((p) => of('first', p).value), [1, 1, 0]);
  assert.deepEqual([
    of('uses', 'A1').value,
    of('setup', 'A').value,
    m.teams.filter((x) => x.metric === 'setup' && x.who === 'B').length
  ], [2, 1, 5]);
  assert.deepEqual([of('op', 'B3').value, of('op', 'B').value, of('op', 'A').value], [1, 1, 0]);
  const quiet = marksOf(round(), five).players.filter((x) => x.metric === 'first');
  assert.deepEqual([quiet.length, quiet.some((x) => x.value)], [10, false]);
  assert.equal(m.teams.filter((x) => x.metric === 'setup' && x.who === 'A').reduce((n, x) => n + x.weight, 0), 1);
});
test('the comparison leaves out the own team and matches a plain second count', () => {
  const marks: Mark[] = [];
  let seed = 7;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const team = 'ABC'[i % 3];
    marks.push({
      metric: 'first',
      who: `${team}${i % 2}`,
      team,
      like: `x${Math.floor(roll() * 3)}`,
      value: Number(roll() < 0.3),
      weight: 1,
      game: `g${i % 9}`,
      date: '2030'
    });
  }
  // A0 also played for B once. Those rounds must not be their own comparison.
  for (let i = 0; i < 90; i++) marks.push({
    metric: 'first',
    who: 'A0',
    team: 'B',
    like: `x${i % 3}`,
    value: 1,
    weight: 1,
    game: `old${i % 9}`,
    date: '2029'
  });
  const s = styles(marks).get('A0')![0], mine = marks.filter((m) => m.who === 'A0');
  const usual = mine.reduce((n, m) => {
    const o = marks.filter((x) => x.like === m.like && x.team !== m.team && x.who !== 'A0');
    return n + o.filter((x) => x.value).length / o.length;
  }, 0) / mine.length;
  assert.ok(Math.abs(s.others - usual) < 1e-9);
  assert.ok(Math.abs(s.mean - mine.filter((m) => m.value).length / mine.length) < 1e-9);
  assert.equal(styles(marks.filter((m) => m.team === 'A')).get('A0')!.length, 0);
});
test('labels need enough rounds and matches, and say "not enough data" otherwise', () => {
  const s = (rounds: number, gap: number, games = 5): Style[] => ['first', 'op', 'uses'].map((metric) => ({
    metric,
    rounds,
    games,
    mean: 0.4,
    others: 0.3,
    base: 5000,
    gap: metric === 'first' ? gap : 0
  }) as Style);
  assert.equal(labelsOf(s(59, 0.2), PLAYER_LABELS), null);
  assert.equal(labelsOf(s(90, 0.2, 3), PLAYER_LABELS), null);
  assert.equal(labelsOf(s(90, 0.2).slice(0, 1), PLAYER_LABELS), null, 'one number alone is not a style');
  assert.equal(labelsOf(undefined, PLAYER_LABELS), null);
  assert.deepEqual(labelsOf(s(90, 0.04), PLAYER_LABELS), []);
  const [f] = labelsOf(s(90, 0.06), PLAYER_LABELS)!;
  assert.equal(f.label.name, 'First fighter');
  assert.equal(
    factOf(f),
    'Got the first kill or died first in 40% of rounds, others 30%. From 90 rounds in 5 matches, next to 5,000 rounds by others.'
  );
  assert.equal(labelsOf(s(90, -0.06), PLAYER_LABELS)![0].label.name, 'Late fighter');
});
