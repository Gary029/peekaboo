import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answerCounts,
  answerKeys,
  choosePool,
  cohortKey,
  forwardCheck,
  fullBuy,
  indexRounds,
  nameCheckMaps,
  personalKey,
  splitGames,
  type Observation
} from './answers.ts';
import type { Round } from './types.ts';

const r = (): Round => ({
  series: 's',
  game: 'g',
  session: 1,
  round: 2,
  date: '2030-01-01T00:00:00Z',
  map: 'haven',
  attack: { team: 'A', name: 'A', agents: [], loadout: 20000 },
  defend: { team: 'B', name: 'B', agents: [], loadout: 20000 },
  winner: 'B',
  winType: null,
  plant: null,
  end: 100,
  operator: [],
  kills: [{ t: 15, killer: 'p', killerTeam: 'A', victim: 'q', victimTeam: 'B', at: null, from: null }],
  casts: [
    { t: -5, team: 'B', player: 'q', agent: 'sova', ability: 'bolt', x: 1, y: 1 },
    { t: 14, team: 'B', player: 'q', agent: 'sova', ability: 'bolt', x: 1, y: 1 },
    { t: 15, team: 'B', player: 'q', agent: 'sova', ability: 'late', x: 1, y: 1 }
  ]
});
const grid = { x0: 0, y0: 0, cell: 100, cols: 1, rows: 1 };
const obs = (i: number, keys: string[], won = false, team = 'A'): Observation => ({
  id: `${i}`,
  team,
  won,
  answers: new Set(keys)
});

test('only opposing casts strictly before first kill count, deduplicated; timing uses live clock boundaries', () => {
  const keys = answerKeys(r(), 'attack', grid, [0]);
  assert.deepEqual(
    [...keys].sort(),
    [JSON.stringify(['ability', 'bolt', 0]), JSON.stringify(['timing', '15-30'])].sort()
  );
  const round = r();
  round.kills[0].t = 14.9;
  assert.ok(answerKeys(round, 'attack', grid, [0]).has(JSON.stringify(['timing', 'before-15'])));
  round.kills[0].t = 30;
  assert.ok(answerKeys(round, 'attack', grid, [0]).has(JSON.stringify(['timing', 'after-30'])));
});

test('a suicide or team kill cannot determine the first fight', () => {
  const round = r();
  round.kills.unshift(
    { t: 1, killer: null, killerTeam: null, victim: 'q', victimTeam: 'B', at: null, from: null },
    { t: 3, killer: 'p', killerTeam: 'A', victim: 'p2', victimTeam: 'A', at: null, from: null }
  );
  assert.ok(answerKeys(round, 'attack', grid, [0]).has(JSON.stringify(['timing', '15-30'])));
});

test('kills outside the live round do not set timing and no valid kill has no answers', () => {
  const round = r();
  round.kills.unshift({ ...round.kills[0], t: -1 }, { ...round.kills[0], t: 101 });
  assert.ok(answerKeys(round, 'attack', grid, [0]).has(JSON.stringify(['timing', '15-30'])));
  round.kills = [round.kills[0], round.kills[1]];
  assert.deepEqual([...answerKeys(round, 'attack', grid, [0])], []);
});

test('full buy includes the 19000 boundary for both sides, but not missing values', () => {
  const round = r();
  round.attack.loadout = 19000;
  round.defend.loadout = 19000;
  assert.equal(fullBuy(round), true);
  round.defend.loadout = 18999;
  assert.equal(fullBuy(round), false);
  round.defend.loadout = NaN;
  assert.equal(fullBuy(round), false);
});

test('check place grids do not mix the old and current versions of Lotus', () => {
  const old = { ...r(), map: 'lotus', game: 'old', casts: [{ ...r().casts[0], x: -50000, y: -50000 }], kills: [] };
  const current = {
    ...r(),
    map: 'lotus',
    game: 'current',
    casts: [{ ...r().casts[0], x: 50000, y: 50000 }],
    kills: []
  };
  const patch = (x: Round) => x.game === 'old' ? '12.04' : '12.05';
  const together = nameCheckMaps([old, current], patch).find((x) => x.map === 'lotus')!;
  const alone = nameCheckMaps([current], patch).find((x) => x.map === 'lotus')!;
  assert.deepEqual(together.grid, alone.grid);
});

test('answers require ten with and without and sort by usage, not wins', () => {
  const a = JSON.stringify(['ability', 'a', 0]),
    b = JSON.stringify(['ability', 'b', 0]),
    rare = JSON.stringify(['timing', 'before-15']);
  const rs = Array.from(
    { length: 30 },
    (_, i) => obs(i, [...(i < 15 ? [a] : []), ...(i < 12 ? [b] : []), ...(i < 9 ? [rare] : [])], i >= 15)
  );
  const found = answerCounts(rs);
  assert.deepEqual(found.map((x) => x.kind === 'ability' ? x.ability : x.timing), ['a', 'b']);
  assert.deepEqual(found[0].with, { wins: 0, rounds: 15 });
  assert.deepEqual(found[0].without, { wins: 15, rounds: 15 });
});

test('fallback only when personal sample below 15, adds other teams once per round', () => {
  const own = Array.from({ length: 14 }, (_, i) => obs(i, []));
  const extra = [obs(14, [], false, 'B'), obs(14, [], false, 'B'), obs(15, [], false, 'A')];
  assert.deepEqual(choosePool(own, extra, 'A'), { pooled: true, rounds: [...own, extra[0]] });
  assert.deepEqual(choosePool([...own, obs(16, [])], extra, 'A'), { pooled: false, rounds: [...own, obs(16, [])] });
});

test('only two full buys and known winners enter cohorts, with duplicate casts counted once', () => {
  const good = r();
  good.casts.push({ t: -5, team: 'A', player: 'p', agent: 'cypher', ability: 'trapwire', x: 1, y: 1 });
  good.casts.push({ ...good.casts.at(-1)! });
  const low = { ...good, round: 3, attack: { ...good.attack, loadout: 18999 } };
  const unknown = { ...good, round: 4, winner: null };
  const output = indexRounds({ grid, near: [0], rounds: [good, low, unknown] });
  const group = output.cohorts.get(cohortKey('haven', 'attack', 'trapwire', 0))!;
  const mine = output.personal.get(personalKey('A', 'haven', 'attack', 'p', 'cypher', 'trapwire', 0))!;
  assert.equal(group.length, 1);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].won, true); // winner is the team answering the habit
  assert.throws(() => indexRounds({ grid, near: [0], rounds: [good, good] }), /Duplicate round/);
});

test('a game overlapping the holdout cutoff is not used as earlier data', () => {
  const first = { ...r(), series: 'first', game: 'first', date: '2030-01-01T00:00:00Z' };
  const overlap = { ...r(), series: 'overlap', game: 'overlap', date: '2030-01-01T01:00:00Z' };
  const testGame = { ...r(), series: 'test', game: 'test', date: '2030-01-01T02:00:00Z' };
  const rs = [first, overlap, testGame, { ...testGame, round: 3 }];
  const split = splitGames(rs, (x) => Date.parse(x.date) + (x.game === 'overlap' ? 7200 : 1) * 1000);
  assert.deepEqual(split.earlier.map((x) => x.game), ['first']);
  assert.deepEqual(split.later.map((x) => x.game), ['test', 'test']);
});

test('the split is weighted by full-buy rounds and accounts for the complete earlier series', () => {
  const first = { ...r(), series: 'first', game: 'first', date: '2030-01-01T00:00:00Z' };
  const low = {
    ...r(),
    series: 'low',
    game: 'low',
    date: '2030-01-02T00:00:00Z',
    attack: { ...r().attack, loadout: 0 }
  };
  const middle = { ...r(), series: 'middle', game: 'middle', date: '2030-01-03T00:00:00Z' };
  const trailing = { ...low, series: 'middle', game: 'middle2', date: '2030-01-03T01:00:00Z' };
  const late = { ...r(), series: 'late', game: 'late', date: '2030-01-03T02:00:00Z' };
  const split = splitGames(
    [
      first,
      ...Array.from({ length: 10 }, (_, round) => ({ ...low, round })),
      middle,
      trailing,
      late,
      { ...late, round: 3 }
    ],
    (x) => Date.parse(x.date) + (x.game === 'middle2' ? 7200 : 1) * 1000, fullBuy
  );
  assert.equal(split.cutoff, late.date.replace('Z', '.000Z'));
  assert.deepEqual(split.earlier.filter(fullBuy).map((x) => x.series), ['first']);
  assert.deepEqual(split.later.filter(fullBuy).map((x) => x.series), ['late', 'late']);
});

test('split holds out whole games, excludes overlaps, and test selects answer using earlier outcomes only', () => {
  const early = { ...r(), series: 'early', game: 'early', date: '2030-01-01T00:00:00Z', end: 10 };
  const late = { ...r(), series: 'late', game: 'late', date: '2030-01-02T00:00:00Z', end: 10 };
  const split = splitGames([early, late]);
  assert.deepEqual(split.earlier.map((x) => x.game), ['early']);
  assert.deepEqual(split.later.map((x) => x.game), ['late']);
  const a = JSON.stringify(['ability', 'a', 0]), b = JSON.stringify(['ability', 'b', 0]);
  const before = Array.from({ length: 40 }, (_, i) => obs(i, i < 20 ? [a] : [b], i < 20));
  const after = Array.from({ length: 40 }, (_, i) => obs(i + 100, i < 20 ? [a] : [b], i >= 20));
  const check = forwardCheck(new Map([['h', before]]), new Map([['h', after]]));
  assert.equal(check.tests, 1);
  assert.equal(check.earlier, 1);
  assert.equal(check.later, -1);
  assert.equal(check.better, 0);
  assert.equal(check.earlierHabitRoundObservations, 40);
  assert.equal(check.laterHabitRoundObservations, 40);
  assert.equal(check.earlierUniqueRounds, 40);
  assert.equal(check.laterUniqueRounds, 40);
});

test('all games in a series are on one side of the holdout', () => {
  const early = { ...r(), series: 'a', game: 'a1', date: '2030-01-01T00:00:00Z' };
  const next = { ...r(), series: 'b', game: 'b1', date: '2030-01-02T00:00:00Z' };
  const nextGame = { ...next, game: 'b2', date: '2030-01-02T01:00:00Z' };
  const later = { ...r(), series: 'c', game: 'c1', date: '2030-01-03T00:00:00Z' };
  const split = splitGames([early, next, nextGame, later]);
  assert.equal(split.earlier.some((x) => x.series === 'b') && split.later.some((x) => x.series === 'b'), false);
});
