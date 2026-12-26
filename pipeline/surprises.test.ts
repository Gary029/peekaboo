import test from 'node:test';
import assert from 'node:assert/strict';
import { lineups } from './map-counts.ts';
import {
  analyseMap,
  band,
  BANDS,
  buysIn,
  carriedAt,
  currentMap,
  mainGun,
  RARE,
  roundKey,
  suppressSmallOperatorSet,
  usesIn,
  type GearRound,
  type SurprisesData
} from './surprises.ts';
import type { Round } from './types.ts';
import type { Named } from './watch.ts';

// Invented matches only.
const round = (game: string, n: number, t: number, team = 'T', player = 'p'): Round => ({
  series: 's', session: 1, game, map: 'haven', date: '2030-01-01', round: n,
  attack: { team: 'A', name: 'A', loadout: 0, agents: [] }, defend: { team, name: team, loadout: 0, agents: ['agent'] },
  winner: team, winType: null, plant: null, end: 100, kills: [], operator: [],
  casts: [{ t, team, player, agent: 'agent', ability: 'ability', x: 50, y: 50 }],
});
const gear = (r: Round, gun = 'vandal', loadout = 19000): GearRound => ({
  game: r.game, session: r.session, round: r.round,
  teams: { [r.defend.team]: { loadout, money: 0 } }, players: { [r.casts[0].player]: { start: [gun], changes: [] } },
  timingVersion: 1, startedAt: '2030-01-01T00:00:00Z', liveAt: '2030-01-01T00:00:30Z', roster: {},
  firstCasts: [
    ...Map.groupBy(
      [...r.casts].sort((a, b) => a.t - b.t),
      (c) => `${c.team}|${c.player}|${c.ability}`
    ).values()
  ].map(([c]) => ({
    eventId: 'event',
    at: '2030-01-01T00:00:30Z',
    t: c.t,
    team: c.team,
    player: c.player,
    agent: c.agent,
    ability: c.ability,
    position: { x: c.x, y: c.y },
  }))
});
const named = (rounds: Round[]): Named => ({
  map: 'haven',
  rounds,
  grid: { x0: 0, y0: 0, cell: 100, cols: 1, rows: 1 },
  near: [2]
});
const run = (rs: Round[], gs: GearRound[] = rs.map((r) => gear(r))) => analyseMap(
  named(rs),
  new Map(gs.map((g) => [roundKey(g), g])),
  { T: ['p'] },
  () => ({ patch: '12.05', number: 1 })
);

test('only current map versions qualify', () => {
  assert.equal(currentMap('lotus', '12.04'), false);
  assert.equal(currentMap('lotus', '12.05'), true);
  assert.equal(currentMap('pearl', '11.07'), false);
  assert.equal(currentMap('pearl', '11.08'), true);
  assert.equal(currentMap('ascent', '12.05'), false);
});

test('time bands include negative casts and have exact boundaries', () => {
  assert.deepEqual(
    [-1, 0, 14.999, 15, 29.999, 30, 59.999, 60].map(band),
    [BANDS[0], BANDS[1], BANDS[1], BANDS[2], BANDS[2], BANDS[3], BANDS[3], BANDS[4]]
  );
  const r = round('g', 2, 4);
  r.casts.push({ ...r.casts[0], t: -1 });
  assert.equal(usesIn(r, named([r]), gear(r))[0].t, -1);
  assert.equal(usesIn(r, named([r]), gear(r))[0].carried, null);
});
test('inventory records carried guns, not active guns, and changes apply at their times', () => {
  const p = {
    start: ['classic', 'vandal'],
    changes: [{ t: 10, items: ['classic', 'operator', 'vandal'] }, { t: 20, items: [] }]
  };
  assert.equal(carriedAt(p, -1), null);
  assert.deepEqual(carriedAt(p, 9.99), ['classic', 'vandal']);
  assert.equal(carriedAt(p, 10), null);
  assert.deepEqual(carriedAt(p, 10.1), ['classic', 'operator', 'vandal']);
  assert.deepEqual(carriedAt(p, 20.1), []);
  assert.equal(mainGun(['classic', 'vandal']), 'vandal');
  assert.equal(mainGun(['classic']), 'classic');
  assert.equal(mainGun([]), null);
  assert.equal(mainGun(['operator', 'vandal']), null);
});
test('Operator comparisons use ownership at the cast, not the buy snapshot', () => {
  const r = round('g', 2, 20), g = gear(r, 'vandal');
  g.players.p.changes.push({ t: 10, items: ['operator'] });
  assert.equal(usesIn(r, named([r]), g)[0].op, true);
  g.firstCasts[0].t = -1;
  assert.equal(usesIn(r, named([r]), g)[0].op, null);
  g.firstCasts[0].t = -0.001;
  assert.equal(usesIn(r, named([r]), g)[0].op, null);
});
test('gun rounds require a full buy, known single primary, and are not rounds 1 or 13', () => {
  const r = round('g', 2, 0), played = lineups([r]);
  assert.equal(buysIn(r, gear(r, 'judge', 18999), played).length, 0);
  assert.equal(buysIn(r, gear(r, 'judge', 19000), played)[0].gun, 'judge');
  for (const n of [1, 13]) {
    const x = { ...r, round: n };
    assert.equal(buysIn(x, gear(x), played).length, 0);
  }
  const g = gear(r);
  g.players.p.start.push('operator');
  assert.equal(buysIn(r, g, played).length, 0);
});
test('time uses other matches, retains comparison sample, and enforces ten-second proximity', () => {
  const prior = Array.from({ length: 30 }, (_, i) => round('old', i + 2, 0)),
    others = Array.from({ length: 30 }, (_, i) => round('league', i + 2, 0, 'O', 'q'));
  const current = round('new', 2, 60), rs = [...prior, ...others, current];
  let list = run(rs).lists['T|haven'];
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'time');
  assert.deepEqual(list[0].own, { n: 0, total: 30 });
  assert.deepEqual(list[0].others, { n: 0, total: 30 });
  assert.deepEqual(list[0].usual, { what: BANDS[1], n: 30, total: 30 });
  assert.equal(list[0].place, 2);
  prior[0].casts[0].t = 50;
  list = run(rs).lists['T|haven'];
  assert.equal(list.length, 1);
  prior[1].casts[0].t = 50;
  list = run(rs).lists['T|haven'];
  assert.equal(list.length, 0);
  assert.equal(run([...prior.slice(0, 14), ...others, current]).lists['T|haven'].length, 0);
});
test('a use before the round starts is never a time surprise', () => {
  const prior = Array.from({ length: 30 }, (_, i) => round('old', i + 2, 0)),
    others = Array.from({ length: 30 }, (_, i) => round('league', i + 2, 0, 'O', 'q'));
  assert.equal(run([...prior, ...others, round('new', 2, -40)]).lists['T|haven'].length, 0);
});
test('rare qualifying guns compare to same-side agent other teams and exclude the judged game', () => {
  const prior = Array.from({ length: 20 }, (_, i) => round('old', i + 2, 0)),
    others = Array.from({ length: 30 }, (_, i) => round('league', i + 2, 0, 'O', 'q'));
  const current = round('new', 2, 0),
    rs = [...prior, ...others, current],
    gs = rs.map((r) => gear(r, r === current ? 'operator' : 'vandal'));
  const list = run(rs, gs).lists['T|haven'];
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'gun');
  assert.equal(list[0].gun, 'operator');
  assert.ok(list[0].chance < RARE);
  assert.deepEqual(list[0].own, { n: 0, total: 19 });
  assert.deepEqual(list[0].others, { n: 0, total: 29 });
  assert.equal(run(rs, gs).lists['T|haven'][0].usual.what, 'vandal');
  gs.at(-1)!.players.p.start = ['phantom'];
  assert.equal(run(rs, gs).lists['T|haven'].length, 0);
});
test('Operator comparison needs 15 uses in both groups and five distinct cases globally', () => {
  const rs = Array.from({ length: 30 }, (_, i) => round('g', i + 2, i < 15 ? 0 : 30));
  const gs = rs.map((r, i) => gear(r, i < 15 ? 'operator' : 'vandal'));
  const cases = run(rs, gs).operator['T|haven'];
  assert.equal(cases.length, 1);
  assert.deepEqual(cases[0].with, { n: 15, total: 15 });
  assert.deepEqual(cases[0].without, { n: 0, total: 15 });
  assert.equal(run(rs.slice(1), gs.slice(1)).operator['T|haven'].length, 0);
  const result: SurprisesData = {
    rare: RARE,
    bands: BANDS,
    lists: {},
    operator: { a: Array(4).fill(cases[0]) },
    operatorCases: 0
  };
  suppressSmallOperatorSet(result);
  assert.equal(result.operatorCases, 4);
  assert.deepEqual(result.operator, {});
  result.operator = { a: Array(5).fill(cases[0]) };
  suppressSmallOperatorSet(result);
  assert.equal(result.operator.a.length, 5);
});
test('one player fills at most three places in a list', () => {
  const prior = Array.from({ length: 30 }, (_, i) => round('old', i + 2, 0));
  const league = Array.from({ length: 30 }, (_, i) => round('league', i + 2, 0, 'O', 'q'));
  const current = Array.from({ length: 20 }, (_, i) => round('new', i + 2, 60));
  assert.equal(run([...prior, ...league, ...current]).lists['T|haven'].length, 3);
});
test('Operator gap includes exactly twenty points but excludes smaller gaps', () => {
  const rs = Array.from({ length: 30 }, (_, i) => round('g', i + 2, i < 3 ? 0 : 30));
  const gs = rs.map((r, i) => gear(r, i < 15 ? 'operator' : 'vandal'));
  assert.equal(run(rs, gs).operator['T|haven'].length, 1);
  gs[2].firstCasts[0].t = 30;
  assert.equal(run(rs, gs).operator['T|haven'].length, 0);
});

test('uses the unpositioned raw first cast and refuses missing timing extracts', () => {
  const r = round('g', 2, 45), g = gear(r);
  g.firstCasts[0].t = -2;
  g.firstCasts[0].position = null;
  const [use] = usesIn(r, named([r]), g);
  assert.equal(use.t, -2);
  assert.equal(use.place, null);
  assert.throws(() => usesIn(r, named([r]), undefined), /old gear timing/);
  assert.throws(() => usesIn(r, named([r]), { ...g, timingVersion: 0 } as unknown as GearRound), /old gear timing/);
  g.firstCasts[0].agent = '';
  assert.throws(() => usesIn(r, named([r]), g), /old gear timing/);
});
