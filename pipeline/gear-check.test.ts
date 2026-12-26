import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGear, mainGun, timeBand, type GameInfo, type GearFile } from './gear-check.ts';
import type { Round, Side } from './types.ts';

const side = (team: string): Side => ({ team, name: team, loadout: 20000, agents: ['sage'] });
type Fixture = { rounds: Round[]; gear: GearFile[]; info: GameInfo[] };

function fixture(): Fixture { return { rounds: [], gear: [], info: [] }; }

function game(
  f: Fixture,
  id: string,
  day: number,
  player: string,
  team: string,
  times: number[],
  gun = 'vandal',
  map = 'haven',
  patch = '12.05'
) {
  const date = new Date(Date.UTC(2026, 0, day)).toISOString(), gear: GearFile = { series: id, rounds: [] };
  f.info.push({ game_id: id, session: '1', title: 'val', session_valid: 'True', patch });
  times.forEach((t, i) => {
    const round = i + 2;
    f.rounds.push({
      series: id,
      session: 1,
      game: id,
      date,
      round,
      map,
      attack: side(team),
      defend: side('opponent'),
      winner: team,
      winType: null,
      plant: null,
      end: 100,
      kills: [],
      operator: [],
      casts: [{ t, x: 0, y: 0, team, player, agent: 'sage', ability: 'slow-orb' }]
    });
    gear.rounds.push({
      game: id,
      session: 1,
      round,
      teams: { [team]: { loadout: 19000, money: 0 } },
      players: { [player]: { start: ['classic', gun], changes: [] } },
      timingVersion: 1,
      startedAt: date,
      liveAt: date,
      roster: { [player]: { team, agent: 'sage' } },
      firstCasts: [
        {
          eventId: 'event',
          at: date,
          t,
          team,
          player,
          agent: 'sage',
          ability: 'slow-orb',
          position: { x: 0, y: 0 }
        }
      ]
    });
  });
  f.gear.push(gear);
}

function sample(): Fixture {
  const f = fixture();
  game(f, 'p1', 1, 'p', 'A', Array(20).fill(5));
  game(f, 'others', 2, 'q', 'B', Array(40).fill(20));
  game(f, 'p2', 3, 'p', 'A', Array(20).fill(5));
  game(f, 'p3', 4, 'p', 'A', [60], 'operator');
  game(f, 'p4', 5, 'p', 'A', [60], 'operator');
  return f;
}

const run = (f: Fixture) => checkGear(f.rounds, f.gear, f.info);

test('time bands include setup and have the specified hard edges', () => {
  assert.deepEqual([-1, 0, 14.99, 15, 29.99, 30, 59.99, 60].map(timeBand), [0, 1, 1, 2, 2, 3, 3, 4]);
  assert.equal(mainGun(['classic', 'operator']), 'operator');
  assert.equal(mainGun(['classic']), 'classic');
  assert.equal(mainGun(['vandal', 'operator']), null);
});

test('learns on earlier matches and tests habits and surprise recurrence on the next match', () => {
  const f = sample(), r = run(f);
  assert.equal(r.time.tests, 2);
  assert.equal(r.time.before, (1 + 40 / 41) / 2);
  assert.equal(r.time.next, 0);
  assert.equal(r.time.others, 0);
  assert.deepEqual(r.timeSurprises, { tests: 1, back: 1, share: 1 });
  assert.deepEqual(r.gunSurprises, { tests: 1, back: 1, share: 1 });
  assert.deepEqual(run({ ...f, rounds: [...f.rounds].reverse(), gear: [...f.gear].reverse() }), r);
});

test('judged or later games and games at the same timestamp do not supply training data', () => {
  const f = sample();
  f.rounds = f.rounds.filter((r) => !['p2', 'p4'].includes(r.game));
  assert.deepEqual(run(f).time, { tests: 0, before: null, next: null, others: null });
  assert.equal(run(f).timeSurprises.tests, 0);
  game(f, 'same-time', 4, 'p', 'A', Array(30).fill(5));
  game(f, 'future', 5, 'p', 'A', Array(30).fill(5));
  const r = run(f);
  assert.equal(r.timeSurprises.tests, 0);
  assert.equal(r.gunSurprises.tests, 0);
});

test('invalid sessions, old Lotus and old Pearl never contribute to training or testing', () => {
  const f = fixture();
  for (const [map, patch] of [['lotus', '12.04'], ['pearl', '11.07']]) {
    game(f, `${map}1`, 1, 'p', 'A', Array(30).fill(5), 'vandal', map, patch);
    game(f, `${map}2`, 2, 'p', 'A', Array(30).fill(5), 'vandal', map, patch);
    game(f, `${map}3`, 3, 'p', 'A', [60], 'operator', map, patch);
    game(f, `${map}4`, 4, 'p', 'A', [60], 'operator', map, patch);
  }
  game(f, 'invalid', 1, 'p', 'A', Array(30).fill(5));
  f.info.find((i) => i.game_id === 'invalid')!.session_valid = 'False';
  const result = run(f);
  assert.equal(result.time.tests, 0);
  assert.equal(result.timeSurprises.tests, 0);
  assert.equal(result.gunSurprises.tests, 0);
});

test('time surprises reject a use within ten seconds of a previous use', () => {
  const f = sample();
  for (const g of f.gear) if (g.series === 'p1' || g.series === 'p2') for (const r of g.rounds) r.firstCasts[0].t = 50;
  assert.equal(run(f).timeSurprises.tests, 0);
});

test('a positioned round cast cannot replace the raw first use', () => {
  const f = sample(), r = f.rounds.find((r) => r.game === 'p3')!;
  r.casts[0].t = 5;
  f.gear.find((g) => g.series === 'p3')!.rounds[0].firstCasts[0].position = null;
  assert.equal(run(f).timeSurprises.tests, 1);
});

test('nonrecurrences remain in both denominators', () => {
  const f = sample();
  f.gear.find((g) => g.series === 'p4')!.rounds[0].firstCasts[0].t = 20;
  f.gear.find((g) => g.series === 'p4')!.rounds[0].players.p.start = ['classic', 'vandal'];
  const result = run(f);
  assert.deepEqual(result.timeSurprises, { tests: 1, back: 0, share: 0 });
  assert.deepEqual(result.gunSurprises, { tests: 1, back: 0, share: 0 });
});

test('a next match without the ability counts as a surprise miss but has no time-habit share', () => {
  const f = sample();
  f.gear.find((g) => g.series === 'p4')!.rounds[0].firstCasts[0].ability = 'barrier-orb';
  const result = run(f);
  assert.deepEqual(result.timeSurprises, { tests: 1, back: 0, share: 0 });
  assert.equal(result.time.tests, 1);
});

test('a different agent is not the next match for a surprise', () => {
  const f = sample();
  f.rounds.find((r) => r.game === 'p4')!.casts[0].agent = 'raze';
  const g = f.gear.find((g) => g.series === 'p4')!.rounds[0];
  g.firstCasts[0].agent = 'raze';
  g.roster.p.agent = 'raze';
  assert.equal(run(f).timeSurprises.tests, 0);
  assert.equal(run(f).gunSurprises.tests, 0);
});

test('an overlapping earlier-started game cannot supply future rounds', () => {
  const f = sample();
  f.rounds.find((r) => r.game === 'p2')!.date = new Date(Date.UTC(2026, 0, 6)).toISOString();
  assert.deepEqual(run(f).time, { tests: 1, before: 20 / 21, next: 0, others: 0 });
});

test('a round that has started but not ended cannot supply training data', () => {
  const shortHistory = () => {
    const f = sample();
    f.rounds = f.rounds.filter((r) => r.game !== 'p1' || r.round < 12);
    return f;
  };
  assert.equal(run(shortHistory()).timeSurprises.tests, 1);
  const f = shortHistory(), g = f.gear.find((g) => g.series === 'p2')!;
  for (const r of g.rounds) r.liveAt = '2026-01-03T23:59:30.000Z';
  assert.equal(run(f).timeSurprises.tests, 0);
  const unknown = shortHistory();
  unknown.rounds.find((r) => r.game === 'p2')!.end = null;
  assert.equal(run(unknown).timeSurprises.tests, 0);
});

test('gun checks exclude pistol rounds, partial buys and incomplete gear rather than count unknowns as misses', () => {
  const f = sample();
  delete f.gear.find((g) => g.series === 'p4')!.rounds[0].players.p;
  assert.deepEqual(run(f).gunSurprises, { tests: 0, back: 0, share: null });
  const full = sample();
  full.gear.find((g) => g.series === 'p3')!.rounds[0].teams.A.loadout = 18999;
  assert.equal(run(full).gunSurprises.tests, 0);
  const pistol = sample();
  pistol.rounds.find((r) => r.game === 'p3')!.round = 13;
  pistol.gear.find((g) => g.series === 'p3')!.rounds[0].round = 13;
  assert.equal(run(pistol).gunSurprises.tests, 0);
});

test('missing or old timing data fails closed, and roster finds players without positioned casts', () => {
  const f = sample(), expected = run(f);
  for (const r of f.rounds) r.casts = [];
  assert.deepEqual(run(f), expected);
  f.gear.find((g) => g.series === 'p4')!.rounds = [];
  assert.throws(() => run(f), /old gear timing/);
  const old = sample();
  (old.gear[0].rounds[0] as unknown as { timingVersion: number }).timingVersion = 0;
  assert.throws(() => run(old), /old gear timing/);
});
