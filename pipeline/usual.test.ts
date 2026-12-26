import { countMixes } from '../src/agent-types.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { howOften, usualCard, usualId, findUsual, usualProof } from '../src/usual.ts';
import type { MapData, UsualPerson } from '../src/data.ts';
import { gapOf, usually, usualOf } from './usual.ts';
import type { Kill, Round } from './types.ts';

// Made-up teams: no GRID data is used here.
const kill = (t: number, killer: string, killerTeam: string, victim: string, victimTeam: string): Kill => ({
  t,
  killer,
  killerTeam,
  victim,
  victimTeam,
  at: null,
  from: null
});
const round = (over: Partial<Round> = {}): Round => ({
  series: 's',
  session: 1,
  game: 'g',
  map: 'm',
  date: '2026-01-01',
  round: 2,
  attack: { team: 'A', name: 'A', loadout: 0, agents: [] },
  defend: { team: 'D', name: 'D', loadout: 0, agents: [] },
  winner: 'A',
  winType: null,
  plant: { x: 1, y: 1, t: 30 },
  end: 90,
  kills: [kill(20, 'a2', 'A', 'd1', 'D'), kill(10, 'a1', 'A', 'd2', 'D')],
  casts: [],
  operator: [{ t: 5, x: 0, y: 0, team: 'D', player: 'd1', agent: 'jett' }], ...over
});
const five = (t: string) => new Map([[`${t.toLowerCase()}1`, 'jett'], [`${t.toLowerCase()}2`, 'omen']]);
const yes = (r: Round, kind: string) => usualOf(r, five, () => 'A Site').filter((s) => s.kind === kind && s.choice
  === 'yes').map((s) => s.who);

test(
  'the first fight is the earliest kill, for the killer and the player who died',
  () => assert.deepEqual(yes(round(), 'first'), ['a1', 'd2'])
);
test(
  'a team kill or a buy-phase kill is not the first fight',
  () => assert.deepEqual(yes(round({
    kills: [
      kill(-3, 'a2', 'A', 'd1', 'D'),
      kill(4, 'a1', 'A', 'a2', 'A'),
      kill(9, 'd1', 'D', 'a2', 'A')
    ]
  }), 'first'), ['a2', 'd1'])
);
test('the Operator holder is counted, and the other players count as rounds without it', () => {
  assert.deepEqual(yes(round(), 'op'), ['d1']);
  assert.equal(usualOf(round(), five, () => 'A Site').filter((s) => s.kind === 'op').length, 4);
});
test(
  'no plant gives no site and no pace',
  () => assert.equal(usualOf(round({ plant: null }), five, () => 'A Site').some((s) => s.kind === 'site' || s.kind
    === 'pace'), false)
);
test('few rounds are pulled towards other teams', () => {
  const line = (choice: string, game: string) => ({
    kind: 'first' as const,
    map: 'm',
    side: 'attack' as const,
    team: 'A',
    who: 'a1',
    agent: 'jett',
    choice,
    game,
    date: '',
    round: 1
  });
  const [u] = usually(
    [line('yes', '1'), line('yes', '2'), line('', '2'), line('', '2')],
    Array.from({ length: 10 }, (_, i) => line(i < 2 ? 'yes' : '', 'x'))
  );
  assert.deepEqual([u.n, u.rounds, u.games, u.played, u.usual], [2, 4, 2, 2, 0.2]);
  assert.ok(gapOf(u) > 0 && gapOf(u) < 0.3);
});
test('a card points to its line, and fits the screen and the server', () => {
  const d = { players: { a1: 'Ann' } } as unknown as MapData;
  for (const kind of ['first', 'stand', 'op'] as const) {
    const p: UsualPerson = {
      kind,
      side: 'defend',
      player: 'a1',
      agent: 'jett',
      what: kind === 'stand' ? 'A Site' : 'yes',
      n: 20,
      rounds: 40,
      games: 3,
      played: 4,
      usual: 0.2,
      gap: 0.2
    }, c = usualCard(d, 'A', 'm', p);
    assert.equal(findUsual({
      'A|m': {
        sites: [],
        pace: [],
        agents: [],
        matches: 4,
        types: countMixes([], []),
        people: [p]
      }
    }, c.habit), p);
    assert.equal(c.habit, usualId('A', 'm', p));
    assert.ok(c.title.length <= 80 && c.detail.length <= 300 && c.habit.length <= 200);
    assert.match(usualProof(p), /20 of 40 rounds \(50%\).*20%/);
  }
});

test('"often" needs at least half of the rounds', () => {
  const person = (n: number, rounds: number) => ({ n, rounds }) as UsualPerson;
  assert.equal(howOften(person(8, 16)), 'often');
  assert.equal(howOften(person(5, 16)), 'sometimes');
});
