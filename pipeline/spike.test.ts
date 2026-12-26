import test from 'node:test';
import assert from 'node:assert/strict';
import { checkObservations, compare, splitHalf } from './spike-check.ts';
import type { CheckObservation } from './spike-check.ts';
import { countSpike, MAX_PLANT, packAbilities, roundKey, unpackAbilities } from './spike.ts';
import { afterPlant } from '../src/spike-logic.ts';
import type { SpikeAbility, SpikeData, SpikeInput, SpikeMap, SpikeRound } from './spike-types.ts';
import type { Cast, Kill, Round } from './types.ts';

const round = (series: string, date: string): Round => ({
  series, game: series, session: 1, round: 1, date, map: 'haven',
  attack: { team: 'A', name: 'A', loadout: 0, agents: [] }, defend: { team: 'B', name: 'B', loadout: 0, agents: [] },
  winner: 'A', winType: null, plant: null, end: 100, casts: [], kills: [], operator: []
});

test('spike holdout keeps series whole and drops earlier series overlapping the cutoff', () => {
  const first = round('first', '2030-01-01T00:00:00Z'), overlap = round('overlap', '2030-01-01T01:00:00Z');
  const later = round('later', '2030-01-01T02:00:00Z'), final = round('final', '2030-01-01T03:00:00Z');
  const result = splitHalf(
    [first, overlap, later, final],
    (r) => Date.parse(r.date) + (r === overlap ? 7200 : 1) * 1000
  );
  assert.deepEqual(result.earlier, [first]);
  assert.deepEqual(result.later, [later, final]);
  assert.deepEqual(splitHalf([first], () => 0), { earlier: [], later: [] });
});

test('spike check reports empty samples and differences rather than assuming recurrence', () => {
  assert.equal(compare([]).before, null);
  assert.deepEqual(
    compare([{ before: 0.8, next: 0.2, beforeN: 10, nextN: 5 }]),
    {
      cases: 1,
      beforeRounds: 10,
      nextRounds: 5,
      before: 0.8,
      next: 0.2,
      meanAbsoluteChange: 0.6000000000000001,
      correlation: null
    }
  );
  assert.deepEqual(
    compare([{ before: 0, next: 1, beforeN: 1, nextN: 2 }, { before: 1, next: 0, beforeN: 100, nextN: 10 }]),
    { cases: 2, beforeRounds: 101, nextRounds: 12, before: 0.5, next: 0.5, meanAbsoluteChange: 1, correlation: -1 }
  );
  assert.equal(compare([
    { before: 0, next: 0, beforeN: 1, nextN: 1 },
    { before: 1, next: 1, beforeN: 1, nextN: 1 }
  ]).correlation, 1);
  assert.equal(compare([
    { before: 1, next: 0, beforeN: 1, nextN: 1 },
    { before: 1, next: 1, beforeN: 1, nextN: 1 }
  ]).correlation, null);
});

test('compact output preserves every count and all screen-visible ability totals and denominators', () => {
  const a = (site: string, ability: string, n: number, games: number): SpikeAbility => ({
    team: 'A',
    map: 'haven',
    side: 'attack',
    player: 'p',
    agent: 'sage',
    site,
    ability,
    n,
    games,
    rounds: 10,
    otherN: 6,
    others: 30,
    place: null,
    placeN: 0,
    habit: false
  });
  const data = {
    all: {},
    teams: {},
    invalid: {},
    abilities: [
      a('A Site', 'wall', 3, 2),
      a('B Site', 'wall', 3, 2),
      a('C Site', 'wall', 0, 0),
      a('C Site', 'one', 1, 1),
      a('C Site', 'two', 1, 1),
      a('A Site', 'rare', 2, 1)
    ]
  } as SpikeData;
  const packed = packAbilities(data),
    sort = (v: SpikeAbility[]) => [...v].sort((
      x,
      y
    ) => `${x.site}|${x.ability}`.localeCompare(`${y.site}|${y.ability}`));
  assert.deepEqual(sort(unpackAbilities(packed)), sort(data.abilities));
  assert.deepEqual(afterPlant(packed, 'A', 'haven', 'attack'), afterPlant(data, 'A', 'haven', 'attack'));
  assert.equal(afterPlant(packed, 'A', 'haven', 'attack')[0].rounds, 30);
});

// All players, rounds and grid labels below are invented; positions at the site labels select a site unambiguously.
const sites = { havenA: { x: 6309, y: -9226 }, havenB: { x: 1885, y: -9231 }, splitA: { x: 6589, y: -6761 } };
const grid: SpikeMap = {
  x0: -10000, y0: -5000, cell: 5000, cols: 4, rows: 4,
  near: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
  places: [{ name: 'Alpha', kind: 'area' }, { name: 'Beta', kind: 'area' }]
};
const ids = (team: string) => Array.from({ length: 5 }, (_, i) => `${team}${i + 1}`);
const roster = (...teams: string[]): NonNullable<SpikeRound['roster']> => Object.fromEntries(teams.flatMap((team) =>
  ids(team).map((player, i) => [player, { team, agent: i === 0 ? 'sage' : `agent-${player}` }])));
const made = (n: number, attack = 'A', defend = 'B', map = 'haven'): SpikeRound => ({
  round: {
    ...round(`game${n}`, '2030-01-01T00:00:00Z'),
    round: n,
    map,
    attack: { team: attack, name: attack, loadout: 0, agents: [] },
    defend: { team: defend, name: defend, loadout: 0, agents: [] },
    winner: attack,
    plant: { ...(map === 'split' ? sites.splitA : sites.havenA), t: 40 },
    end: 100
  },
  plants: 1, roster: roster(attack, defend),
});
const fixture = (rounds: SpikeRound[]): SpikeInput => {
  const teams = new Set(rounds.flatMap(({ round: r }) => [r.attack.team, r.defend.team]));
  return {
    rounds, maps: { haven: grid, split: grid }, lineups: Object.fromEntries([...teams].map((t) => [t, ids(t)])),
    fives: new Map(rounds.flatMap(({ round: r }) => [r.attack.team, r.defend.team].map((t) => [
      `${r.game}|${t}`,
      new Set(ids(t))
    ])))
  };
};
const cast = (player: string, team: string, t: number, ability = 'wall', x = 0, y = 0, agent = 'sage'): Cast =>
  ({ player, team, t, ability, x, y, agent });
const kill = (victim: string, victimTeam: string, t: number): Kill =>
  ({ victim, victimTeam, t, killer: null, killerTeam: null, at: null, from: null });

test('counts round, plant, win, site, clock step, grid and alive advantage separately by map and side', () => {
  const a = made(1), b = made(2), c = made(3, 'B', 'A'), d = made(4), e = made(5, 'A', 'B', 'split');
  a.round.plant!.t = 4.999;
  a.round.kills = [kill('A2', 'A', 1), kill('A2', 'A', 2), kill('B2', 'B', 5)];
  b.round.plant = { ...sites.havenB, t: 5 };
  b.round.winner = 'B';
  b.round.kills = [kill('B2', 'B', 5), kill('B3', 'B', -1)];
  c.round.plant!.t = 104;
  c.round.end = 104;
  c.round.winner = 'A';
  d.round.plant = null;
  d.plants = 0;
  d.round.winner = 'B';
  const result = countSpike(fixture([a, b, c, d, e]));
  assert.deepEqual(result.all.haven, {
    advantage: {
      '-1': { plants: 1, wins: 1 }, '1': { plants: 1, wins: 0 },
      '0': { plants: 1, wins: 0 }
    }, sites: { 'A Site': { plants: 2, wins: 1 }, 'B Site': { plants: 1, wins: 0 } }
  });
  assert.deepEqual(
    result.all.split,
    { advantage: { '0': { plants: 1, wins: 1 } }, sites: { 'A Site': { plants: 1, wins: 1 } } }
  );
  assert.deepEqual(result.teams['A|haven'], {
    attack: {
      rounds: 3,
      plants: 2,
      wins: 1,
      sites: { 'A Site': { plants: 1, wins: 1 }, 'B Site': { plants: 1, wins: 0 } },
      times: { 'A Site': { '0': { plants: 1, wins: 1 } }, 'B Site': { '5': { plants: 1, wins: 0 } } },
      cells: { '4': 1, '8': 1 }
    },
    defend: { rounds: 1, plants: 1, wins: 1, sites: { 'A Site': { plants: 1, wins: 1 } } },
  });
  assert.deepEqual(result.teams['B|haven'].attack.times, { 'A Site': { '100': { plants: 1, wins: 0 } } });
  assert.deepEqual(
    result.teams['B|haven'].defend.sites,
    { 'A Site': { plants: 1, wins: 0 }, 'B Site': { plants: 1, wins: 1 } }
  );
  assert.deepEqual(result.teams['A|split'].attack.sites, { 'A Site': { plants: 1, wins: 1 } });
  assert.equal(result.invalid.outsideGrid, 0);
});

test('after-plant uses count once per alive player, ability, round, match and place', () => {
  const a = made(1), b = made(2), c = made(3), d = made(4);
  b.round.game = a.round.game;
  b.round.series = a.round.series;
  a.round.kills = [kill('A2', 'A', 40), kill('B1', 'B', 41)];
  a.roster!.A2.agent = 'sage';
  a.round.casts = [
    cast('A1', 'A', 39), cast('A1', 'A', 40), cast('A1', 'A', 41), cast('A1', 'A', 42),
    cast('A1', 'A', 43, 'wall', 0, 5000), cast('A1', 'A', 44, 'slow'), cast('A2', 'A', 45),
    cast('B1', 'B', 100), cast('B1', 'B', 100.01), cast('A1', 'B', 50), cast('A1', 'A', 50, 'wall', 0, 0, 'wrong'),
    cast('A1', 'A', NaN), cast('A1', 'A', 50, '')
  ];
  b.round.casts = [cast('A1', 'A', 50, 'wall', 0, 5000), cast('A1', 'A', 51, 'wall', 0, 5000)];
  c.round.kills = [kill('A1', 'A', 10)];
  c.round.casts = [cast('A1', 'A', 50)];
  d.round.casts = [cast('A1', 'A', 50, 'wall', 0, 5000), cast('B1', 'B', 50, 'wall', 99999, 99999)];
  const result = countSpike(fixture([a, b, c, d]));
  assert.deepEqual(
    result.abilities.find((v) => v.player === 'A1' && v.ability === 'wall'),
    {
      team: 'A', map: 'haven', side: 'attack', player: 'A1', agent: 'sage', ability: 'wall', site: 'A Site',
      n: 3, games: 2, rounds: 3, otherN: 0, others: 0, place: 'Beta', placeN: 3, habit: false
    }
  );
  assert.equal(result.abilities.find((v) => v.player === 'A1' && v.ability === 'slow')?.n, 1);
  assert.equal(result.abilities.some((v) => v.player === 'A2'), false);
  assert.deepEqual(
    result.abilities.find((v) => v.player === 'B1'),
    {
      team: 'B', map: 'haven', side: 'defend', player: 'B1', agent: 'sage', ability: 'wall', site: 'A Site',
      n: 2, games: 2, rounds: 4, otherN: 0, others: 0, place: 'Alpha', placeN: 1, habit: false
    }
  );
  assert.equal(result.invalid.afterEndUses, 1);
});

test('other-player baseline excludes the whole team, and separates side, site, map and agent', () => {
  const own = made(1), substitute = made(2), other = made(3, 'C', 'D'), noUse = made(4, 'C', 'D');
  const wrongSide = made(5, 'D', 'C'), wrongSite = made(6, 'C', 'D'), wrongMap = made(7, 'C', 'D', 'split');
  own.round.casts = [cast('A1', 'A', 50)];
  substitute.roster!.A2.agent = 'sage';
  substitute.round.casts = [cast('A2', 'A', 50)];
  other.round.casts = [cast('C1', 'C', 50), cast('C1', 'C', 51)];
  wrongSide.round.casts = [cast('C1', 'C', 50)];
  wrongSide.roster!.D1.agent = 'different';
  wrongSite.round.plant = { ...sites.havenB, t: 40 };
  wrongSite.round.casts = [cast('C1', 'C', 50)];
  wrongMap.round.casts = [cast('C1', 'C', 50)];
  const input = fixture([own, substitute, other, noUse, wrongSide, wrongSite, wrongMap]);
  input.lineups.A = ['A1', 'A3', 'A4', 'A5', 'new'];
  delete input.lineups.C;
  delete input.lineups.D;
  const result = countSpike(input), row = result.abilities.find((v) => v.player === 'A1')!;
  assert.deepEqual([row.n, row.rounds, row.otherN, row.others], [1, 2, 1, 2]);
  assert.equal(result.abilities.some((v) => v.player === 'A2' || v.player === 'C1'), false);
});

test('latest lineup requires three overlapping game players; league counts still include other teams', () => {
  const three = made(1), two = made(2), missing = made(3), four = made(4);
  const input = fixture([three, two, missing, four]);
  input.fives.set(`${three.round.game}|A`, new Set(['A1', 'A2', 'A3', 'old1', 'old2']));
  input.fives.set(`${two.round.game}|A`, new Set(['A1', 'A2', 'old1', 'old2', 'old3']));
  input.fives.delete(`${missing.round.game}|A`);
  input.fives.set(`${four.round.game}|A`, new Set(['A1', 'A2', 'A3', 'A4']));
  for (const { round: r } of input.rounds) r.casts = [cast('A1', 'A', 50)];
  const result = countSpike(input);
  assert.equal(result.all.haven.sites['A Site'].plants, 4);
  assert.equal(result.teams['A|haven'].attack.rounds, 2);
  assert.equal(result.teams['A|haven'].attack.plants, 2);
  assert.equal(result.teams['B|haven'].defend.plants, 4);
  assert.deepEqual([
    result.abilities.find((v) => v.player === 'A1')?.n,
    result.abilities.find((v) => v.player === 'A1')?.rounds
  ], [2, 2]);
});

test('invalid plants, missing coverage and out-of-grid positions are counted without contributing plants', () => {
  const records = Array.from({ length: 18 }, (_, i) => made(i + 1));
  records[0].plants = 2;
  records[1].plants = null;
  records[2].round.plant!.t = -0.001;
  records[3].round.plant!.t = MAX_PLANT + 0.001;
  records[4].round.end = 39.999;
  records[5].round.plant!.t = NaN;
  records[6].round.plant!.x = Infinity;
  records[7].round.plant!.y = NaN;
  records[8].round.plant = null;
  records[9].plants = 0;
  records[10].round.end = null;
  records[11].round.end = NaN;
  records[12].round.end = -1;
  records[13].round.plant = null;
  records[13].plants = 0;
  records[14].round.plant = { x: 100000, y: 100000, t: 0 };
  records[15].round.plant!.t = MAX_PLANT;
  records[15].round.end = MAX_PLANT;
  records[16].roster = null;
  delete records[17].roster!.A1;
  records[0].round.casts = [cast('A1', 'A', 101), cast('A1', 'A', 100), cast('A1', 'A', NaN)];
  const result = countSpike(fixture(records));
  assert.deepEqual(result.invalid, {
    duplicatePlants: 1, duplicateUnknown: 1, negativePlant: 1, latePlant: 1,
    afterEndPlant: 1, invalidPlant: 5, unknownEnd: 3, afterEndUses: 1, missingRoster: 2, outsideGrid: 1
  });
  assert.equal(result.teams['A|haven'].attack.rounds, 18);
  assert.equal(result.teams['A|haven'].attack.plants, 3);
  assert.equal(Object.values(result.all.haven.advantage).reduce((n, v) => n + v.plants, 0), 1);
  assert.equal(result.teams['A|haven'].attack.times!['A Site']['100'].plants, 1);
});

test('unsupported maps and invalid teams or winners do not contribute rounds or diagnostics', () => {
  const unknownMap = made(1), noTeam = made(2), sameTeam = made(3), noWinner = made(4), wrongWinner = made(5);
  unknownMap.round.map = 'unknown';
  noTeam.round.attack.team = '';
  sameTeam.round.defend.team = 'A';
  noWinner.round.winner = null;
  wrongWinner.round.winner = 'C';
  for (const r of [unknownMap, noTeam, sameTeam, noWinner, wrongWinner]) r.plants = 2;
  const result = countSpike(fixture([unknownMap, noTeam, sameTeam, noWinner, wrongWinner]));
  assert.deepEqual(result.all, {});
  assert.deepEqual(result.teams, {});
  assert.deepEqual(result.abilities, []);
  assert.equal(result.invalid.duplicatePlants, 0);
  assert.notEqual(roundKey('a|b', 'c', 1, 2), roundKey('a', 'b|c', 1, 2));
});

test('habit requires 15 alive rounds, two matches, sufficient blended share and separation from others', () => {
  const calculate = (rounds: number, games: number, ownUses: number, otherUses: number, baseline = true) => {
    const own = Array.from({ length: rounds }, (_, i) => {
      const r = made(i + 1);
      r.round.game = `own${i % games}`;
      r.round.series = r.round.game;
      if (i < ownUses) r.round.casts = [cast('A1', 'A', 50)];
      return r;
    });
    const others = baseline ? Array.from({ length: 10 }, (_, i) => {
      const r = made(100 + i, 'C', 'D');
      if (i < otherUses) r.round.casts = [cast('C1', 'C', 50)];
      return r;
    }) : [];
    return countSpike(fixture([...own, ...others])).abilities.find((v) => v.player === 'A1')!;
  };
  assert.equal(calculate(15, 2, 11, 0).habit, true);
  assert.equal(calculate(14, 2, 11, 0).habit, false);
  assert.equal(calculate(15, 1, 11, 0).habit, false);
  assert.equal(calculate(15, 2, 10, 0).habit, false);
  assert.equal(calculate(15, 2, 13, 6).habit, true);
  assert.equal(calculate(15, 2, 13, 7).habit, false);
  assert.equal(calculate(15, 2, 15, 0, false).habit, false);
});

test('a habit exactly ten percentage points above others meets the threshold', () => {
  const own = Array.from({ length: 15 }, (_, i) => {
    const r = made(i + 1);
    r.round.game = `own${i % 2}`;
    r.round.series = r.round.game;
    if (i < 11) r.round.casts = [cast('A1', 'A', 50)];
    return r;
  });
  const others = Array.from({ length: 10 }, (_, i) => {
    const r = made(100 + i, 'C', 'D');
    if (i < 5) r.round.casts = [cast('C1', 'C', 50)];
    return r;
  });
  const row = countSpike(fixture([...own, ...others])).abilities.find((v) => v.player === 'A1')!;
  assert.deepEqual([row.n, row.rounds, row.games, row.otherN, row.others], [11, 15, 2, 5, 10]);
  assert.equal(row.habit, true);
});

const observation = (overrides: Partial<CheckObservation> = {}): CheckObservation => ({
  series: 'early', game: 'early', start: 10, end: 11, team: 'A', map: 'haven', side: 'attack',
  site: 'A Site', time: 40, won: true, eligible: true, alive: [], ...overrides,
});
const person = (player: string, uses: string[], focus = true) => ({ player, agent: 'sage', uses, focus });

test('a habit at exactly thirty percent blended share meets the threshold', () => {
  const own = Array.from({ length: 15 }, (_, i) => {
    const r = made(i + 1);
    r.round.game = `own${i % 2}`;
    r.round.series = r.round.game;
    if (i < 7) r.round.casts = [cast('A1', 'A', 50)];
    return r;
  });
  const others = Array.from({ length: 40 }, (_, i) => {
    const r = made(100 + i, 'C', 'D');
    if (i < 7) r.round.casts = [cast('C1', 'C', 50)];
    return r;
  });
  const row = countSpike(fixture([...own, ...others])).abilities.find((v) => v.player === 'A1')!;
  assert.deepEqual([row.n, row.rounds, row.otherN, row.others, row.habit], [7, 15, 7, 40, true]);
});

test('holdout compares site, time, attacking wins and retakes only across strictly separated series', () => {
  const rows = [
    observation({ series: 'one', start: 1, end: 2, site: 'A Site', time: 20, won: true }),
    observation({ series: 'two', start: 10, end: 11, site: 'B Site', time: 40, won: false }),
    observation({ series: 'two', start: 10, end: 11, side: 'defend', won: false }),
    observation({ series: 'overlap', start: 20, end: 30, site: 'B Site', time: 100, won: true }),
    observation({ series: 'late1', start: 30, end: 31, site: 'A Site', time: 60, won: false }),
    observation({ series: 'late1', start: 30, end: 31, side: 'defend', won: true }),
    observation({ series: 'late2', start: 40, end: 41, site: 'A Site', time: 80, won: true }),
    observation({ series: 'late3', start: 50, end: 51, site: 'B Site', time: 100, won: true }),
    observation({ series: 'ignored', start: 0, end: 1, eligible: false, site: 'B Site', time: 0 }),
    observation({ series: 'late3', start: 50, end: 51, site: null, time: null }),
  ];
  const result = checkObservations(rows);
  assert.equal(result.teamMaps, 1);
  assert.deepEqual(result.site, compare([
    { before: 1 / 2, next: 2 / 3, beforeN: 2, nextN: 3 },
    { before: 1 / 2, next: 1 / 3, beforeN: 2, nextN: 3 },
  ]));
  assert.deepEqual(result.plantTimeSeconds, compare([{ before: 30, next: 80, beforeN: 2, nextN: 3 }]));
  assert.deepEqual(result.attackWin, compare([{ before: 1 / 2, next: 2 / 3, beforeN: 2, nextN: 3 }]));
  assert.deepEqual(result.retake, compare([{ before: 0, next: 1, beforeN: 1, nextN: 1 }]));
  assert.equal(checkObservations([rows[3], rows[4]]).teamMaps, 0);
  const acrossMaps = checkObservations([
    ...rows,
    observation({ series: 'one', start: 30, end: 31, map: 'split', eligible: false })
  ]);
  assert.deepEqual(acrossMaps.plantTimeSeconds, compare([{ before: 40, next: 80, beforeN: 1, nextN: 3 }]));
});

const habitObservations = (laterUses: number): CheckObservation[] => {
  const early = Array.from({ length: 15 }, (_, i) => observation({
    series: i < 8 ? 'early1' : 'early2',
    game: i < 8 ? 'early1' : 'early2', start: i < 8 ? 10 : 20, end: i < 8 ? 11 : 21,
    alive: [person('A1', i < 12 ? ['wall', 'wall'] : []), person('substitute', ['wall'], false)]
  }));
  const late = Array.from({ length: 4 }, (_, i) => observation({
    series: i < 2 ? 'late1' : 'late2',
    game: i < 2 ? 'late1' : 'late2', start: i < 2 ? 30 : 40, end: i < 2 ? 31 : 41,
    alive: [person('A1', i < laterUses ? ['wall', 'wall'] : []), person('substitute', ['wall'], false)]
  }));
  const others = Array.from({ length: 10 }, (_, i) => observation({
    series: 'other', start: 1, end: 2, team: 'B', eligible: false,
    alive: [person(`B${i}`, i < 2 ? ['wall', 'wall'] : [], false)]
  }));
  return [...early, ...late, ...others];
};

test('habit baseline excludes target team and other-team observations ending at or after the cutoff', () => {
  const rows = habitObservations(3);
  rows.push(observation({
    series: 'unselected',
    start: 1,
    end: 2,
    eligible: false,
    alive: [person('Aextra', ['wall'])]
  }));
  rows.push(observation({
    series: 'boundary',
    start: 1,
    end: 2,
    team: 'C',
    eligible: false,
    alive: [person('C0', ['wall'])]
  }));
  rows.push(observation({
    series: 'boundary',
    start: 1,
    end: 30,
    team: 'C',
    eligible: false,
    alive: [person('C1', ['wall'])]
  }));
  rows.push(observation({
    series: 'future',
    start: 40,
    end: 41,
    team: 'C',
    eligible: false,
    alive: [person('C2', ['wall'])]
  }));
  rows.push(observation({
    series: 'wrong-map',
    start: 1,
    end: 2,
    team: 'C',
    map: 'split',
    eligible: false,
    alive: [person('C3', ['wall'])]
  }));
  rows.push(observation({
    series: 'wrong-side',
    start: 1,
    end: 2,
    team: 'C',
    side: 'defend',
    eligible: false,
    alive: [person('C4', ['wall'])]
  }));
  rows.push(observation({
    series: 'wrong-site',
    start: 1,
    end: 2,
    team: 'C',
    site: 'B Site',
    eligible: false,
    alive: [person('C5', ['wall'])]
  }));
  const result = checkObservations(rows);
  assert.equal(result.teamMaps, 1);
  assert.deepEqual(
    result.habits,
    { ...compare([{ before: 0.8, next: 0.75, beforeN: 15, nextN: 4 }]), others: 0.2, laterAboveOthers: 1 }
  );
});

test('habits report negative recurrence and require eligible focused players and baseline samples', () => {
  const rows = habitObservations(0);
  assert.deepEqual(
    checkObservations(rows).habits,
    { ...compare([{ before: 0.8, next: 0, beforeN: 15, nextN: 4 }]), others: 0.2, laterAboveOthers: 0 }
  );
  assert.equal(checkObservations(rows.filter((r) => r.team === 'A')).habits.cases, 0);
  assert.equal(checkObservations(rows.map((r) => r.team === 'A' ? {
    ...r,
    alive: r.alive.map((p) => ({ ...p, focus: false }))
  } : r)).habits.cases, 0);
  assert.equal(checkObservations(rows.map((r) => r.team === 'A' && r.start < 30
    ? { ...r, game: 'one-game' }
    : r)).habits.cases, 0);
  assert.equal(checkObservations(rows.filter((r, i) => r.team !== 'A' || i !== 0)).habits.cases, 0);
  assert.equal(checkObservations(rows.map((r) => r.team === 'A' && r.start >= 30
    ? { ...r, alive: [] }
    : r)).habits.cases, 0);
  assert.equal(checkObservations(rows.map((r) => r.team === 'A' && r.start < 30 ? {
    ...r,
    alive: r.alive.map((p) => ({ ...p, uses: [] }))
  } : r)).habits.cases, 0);
  assert.equal(checkObservations(rows.map((r) => r.team === 'B' ? {
    ...r,
    alive: r.alive.map((p) => ({ ...p, uses: ['wall'] }))
  } : r)).habits.cases, 0);
});

test('holdout recognizes a habit exactly ten percentage points above others', () => {
  let earlyUses = 0, baselineUses = 0;
  const rows = habitObservations(3).map((r) => {
    if (r.team === 'A' && r.start < 30) return { ...r, alive: [person('A1', earlyUses++ < 11 ? ['wall'] : [])] };
    if (r.team === 'B') return { ...r, alive: [person('B', baselineUses++ < 5 ? ['wall'] : [], false)] };
    return r;
  });
  assert.equal(checkObservations(rows).habits.cases, 1);
});
