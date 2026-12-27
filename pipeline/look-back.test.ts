import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FEW_MORE, hideInList, roundClock, type HabitMatches } from '../src/last-match.ts';
import { findHabits } from '../src/cards.ts';
import type { MapData } from '../src/data.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { geometry, lineupBefore, latestGame, lookBack, newest } from './look-back.ts';
import { few, lastLine } from '../src/last-match.ts';
import { verdict } from '../src/look-back-logic.ts';
import type { Cast, Round } from './types.ts';

// Made-up rounds: no GRID data is used here. Team A's player a1 (agent "cy") sets a trapwire at the left place on defence.
// Teams B, C and D play the same agent and do it rarely, so the app's rule sees a habit for a1.
const PLACES = [{ x: 100, y: 100 }, { x: 3900, y: 100 }], NAMES = ['Left', 'Right'], PLAYERS = { a1: 'Ann', b1: 'Bea' };
let n = 0;
const pad = (i: number) => String(i).padStart(2, '0');
/** One round: `def` defends with player `p` on agent cy, and casts trapwire at x if given. Kills spread points over the floor. */
const round = (game: string, date: string, def: string, p: string, x: number | null, att = 'Z'): Round => {
  // Every round has one cast that no rule counts, so the player's agent is known even when the trapwire is not used.
  const casts: Cast[] = [
    { t: 10, team: def, player: p, agent: 'cy', ability: 'blast', x: 2000, y: 100 },
    ...(x === null ? [] : [{ t: -5, team: def, player: p, agent: 'cy', ability: 'trapwire', x, y: 100 }])
  ];
  const kills = Array.from(
    { length: 40 },
    (_, i) => ({
      t: i,
      killer: `${att}1`,
      killerTeam: att,
      victim: p,
      victimTeam: def,
      at: { x: 100 * i, y: 100 },
      from: { x: 100 * i + 50, y: 100 }
    })
  );
  return {
    series: game,
    session: 1,
    game,
    map: 'testmap',
    date,
    round: ++n,
    attack: { team: att, name: `Team ${att}`, loadout: 0, agents: ['jett'] },
    defend: { team: def, name: `Team ${def}`, loadout: 0, agents: ['cy'] },
    winner: def,
    winType: null,
    plant: null,
    end: 90,
    kills,
    casts,
    operator: []
  };
};
/** `count` rounds of one game; the first `hits` use the trapwire at x. */
const game = (id: string, date: string, def: string, p: string, count: number, hits: number, x = 100) =>
  Array.from({ length: count }, (_, i) => round(id, `${date}T1${pad(i % 10)}:00:00Z`, def, p, i < hits ? x : null));

const history = (): Round[] => [
  ...game('a-1', '2030-01-01', 'A', 'a1', 12, 10), ...game('a-2', '2030-01-05', 'A', 'a1', 12, 10),
  ...['B', 'C', 'D'].flatMap((t, i) => game(`${t}-1`, `2030-01-0${2 + i}`, t, `${t.toLowerCase()}1`, 12, 1)),
];
const run = (rounds: Round[]) => lookBack(rounds, rounds, 'A', 'testmap', PLACES, NAMES, PLAYERS, ['trapwire']);
const said = (rounds: Round[]) => run(rounds)?.habits.map(({ after: _, word: __, ...h }) => h);

test('the latest match is looked back on, and the habit found before it uses the app rule', () => {
  const rounds = [...history(), ...game('a-3', '2030-02-01', 'A', 'a1', 12, 3)];
  const e = run(rounds)!;
  assert.equal(e.date, '2030-02-01');
  assert.equal(e.opponent, 'Team A');
  assert.equal(e.habits.length, 1);
  assert.deepEqual(e.habits[0], {
    side: 'defend',
    player: 'Ann',
    agent: 'cy',
    ability: 'trapwire',
    place: 'Left',
    before: { uses: 20, rounds: 24, matches: 2, seen: 2 },
    others: +(3 / 36).toFixed(3),
    othersRounds: 36,
    after: { uses: null, rounds: 12 },
    word: 'Did not'
  }, 'three uses in one match are hidden, and the word is kept: 25% is above other teams, but far below the 83% before');
  assert.equal(few(e.habits[0].after!.uses), '1 to 4');
});

test('"came back" means closer to the player before than to other teams', () => {
  const h = (uses: number, rounds: number) => verdict({
    before: { uses: 18, rounds: 36, matches: 4, seen: 4 },
    others: 0.213,
    after: { uses, rounds }
  });
  assert.equal(h(2, 8), 'Did not');
  assert.equal(h(3, 8), 'Came back');
  assert.equal(h(8, 8), 'Came back');
});

test('another match on the same date as the latest cannot change what was said before', () => {
  const base = [...history(), ...game('a-3', '2030-02-01', 'A', 'a1', 12, 3)];
  // Same day, earlier in the day, A plays elsewhere: a1 never uses the trapwire and B spams it.
  const sameDay = [
    ...game('a-0', '2030-02-01', 'A', 'a1', 30, 0, 3900),
    ...game('B-9', '2030-02-01', 'B', 'b1', 30, 30)
  ].map((r) => ({ ...r, date: r.date.replace('T1', 'T0') }));
  assert.deepEqual(said([...base, ...sameDay]), said(base));
  assert.equal(latestGame([...base, ...sameDay], 'A')!.game, 'a-3');
});

test('a match that runs past midnight never counts its own first rounds as "before"', () => {
  const late = game('a-3', '2030-02-01', 'A', 'a1', 12, 3).map((r, i) => ({
    ...r,
    date: i < 6 ? `2030-02-01T23:5${i}:00Z` : `2030-02-02T00:0${i - 6}:00Z`
  }));
  const e = run([...history(), ...late])!;
  assert.equal(e.date, '2030-02-01');
  assert.deepEqual(e.habits[0].before, { uses: 20, rounds: 24, matches: 2, seen: 2 });
  assert.deepEqual(e.habits[0].after, { uses: null, rounds: 12 });
});

test('a later match by other teams cannot change what was said before', () => {
  const base = [...history(), ...game('a-3', '2030-02-01', 'A', 'a1', 12, 3)];
  const later = [...game('B-9', '2030-03-01', 'B', 'b1', 40, 40), ...game('C-9', '2030-03-02', 'C', 'c1', 40, 0, 3900)];
  assert.deepEqual(said([...base, ...later]), said(base));
});

test('only an earlier date counts: a habit seen only on the match day is not listed', () => {
  const e = run([
    ...game('a-1', '2030-01-01', 'A', 'a1', 12, 0),
    ...game('a-2', '2030-02-01', 'A', 'a1', 12, 12),
    ...game('a-3', '2030-02-01', 'A', 'a1', 12, 12),
    ...['B', 'C'].flatMap((t, i) => game(`${t}-1`, `2030-01-0${2 + i}`, t, `${t.toLowerCase()}1`, 12, 0))
  ])!;
  assert.deepEqual(e.habits, []);
});

test('the same player on an older team is not one of the "other teams"', () => {
  // b1 used to play for B and did the same thing there. Counting those rounds as "other teams" would raise the bar.
  const rounds = [
    ...history().filter((r) => r.defend.team !== 'B'),
    ...game('B-1', '2030-01-02', 'B', 'a1', 12, 12),
    ...game('a-3', '2030-02-01', 'A', 'a1', 12, 3)
  ];
  const h = run(rounds)!.habits[0];
  assert.equal(h.others, +(2 / 24).toFixed(3));
  assert.equal(h.othersRounds, 24);
});

test('after is null when the player did not play that agent on that side, and "not tested" under five rounds', () => {
  const missing = run([...history(), ...game('a-3', '2030-02-01', 'A', 'a9', 12, 0)])!;
  assert.equal(missing.habits[0].after, null);
  assert.equal(missing.habits[0].word, 'Not tested');
  const short = run([...history(), ...game('a-3', '2030-02-01', 'A', 'a1', 4, 4)])!;
  assert.deepEqual(short.habits[0].after, { uses: null, rounds: 4 });
  assert.equal(short.habits[0].word, 'Not tested');
  const miss = run([...history(), ...game('a-3', '2030-02-01', 'A', 'a1', 12, 0)])!;
  assert.equal(miss.habits[0].word, 'Did not');
});

test("today's habit shows the latest match with five rounds, and says when it was missing", () => {
  const h = {
    id: '', team: 'A', map: 'testmap', side: 'defend', player: 'a1', agent: 'cy', ability: 'trapwire', place: 0,
    n: 20, games: 2, rounds: 24, played: 2, usual: 0.08, others: 36, gap: 0.7
  };
  const all = [...history(), ...game('a-3', '2030-02-01', 'A', 'a1', 12, 0), ...game('a-4', '2030-03-01', 'A', 'a1', 3, 3)],
    l = newest(all, geometry(all, PLACES), h)!;
  assert.deepEqual(l, { date: '2030-02-01', n: 0, rounds: 12, back: false });
  assert.match(lastLine(l), /1 Feb 2030\): 0 of 12 rounds\. They may have stopped/);
  assert.equal(newest(all, geometry(all, PLACES), { ...h, player: 'nobody' }), null);
});

test('the line-up is the one of the last match before the day, not the match itself', () => {
  const rounds = [...history(), ...game('a-3', '2030-02-01', 'A', 'a9', 12, 0)];
  assert.deepEqual(lineupBefore(rounds, 'A', '2030-02-01'), ['a1']);
});

test('no earlier match: nothing to say, but the match is still listed', () => {
  const e = run(game('a-1', '2030-01-01', 'A', 'a1', 12, 12))!;
  assert.deepEqual(e, { date: '2030-01-01', opponent: 'Team A', habits: [] });
});

test('hidden numbers in a list of matches cannot be worked out from the total', () => {
  assert.deepEqual(hideInList([11, 6, 0, 9]), [11, 6, 0, 9]);
  // One alone, or several that must all be 1 or all be 4, would follow from the total.
  assert.deepEqual(hideInList([11, 3, 7, 9]), [11, null, FEW_MORE, 9]);
  assert.deepEqual(hideInList([5, 4, 6, 4]), [5, null, FEW_MORE, null]);
  assert.deepEqual(hideInList([9, 2, 6, 3]), [9, null, 6, null]);
});
test('every habit lists its matches, and the published list hides 1 to 4', () => {
  const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8')), d: MapData = read('map'),
    lists: HabitMatches = read('habit-matches'), all = Object.keys(d.teams).flatMap((t) => Object.keys(d.maps).flatMap((m) => findHabits(d, t, m)));
  assert.equal(Object.keys(lists).length, all.length);
  for (const h of all) {
    const l = lists[h.id], shown = l.matches.map((x) => x[2]);
    assert.ok(l.n === h.n && l.rounds === h.rounds && l.matches.length === h.played, h.id);
    assert.equal(l.matches.reduce((s, x) => s + x[3], 0), h.rounds, h.id);
    assert.ok(shown.every((n) => n === null || n === FEW_MORE || n === 0 || n >= 5), h.id);
    if (!shown.includes(null)) assert.equal(shown.reduce<number>((s, n) => s + n!, 0), h.n, h.id);
  }
});
test('a round clock counts down, and after the plant there is no clock', () => {
  assert.equal(roundClock(32), '1:08');
  assert.equal(roundClock(95.4), '0:05');
  assert.equal(roundClock(-4), 'before the round');
  assert.equal(roundClock(70, 58), '12 s after the plant');
});
