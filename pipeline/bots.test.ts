import assert from 'node:assert/strict';
import test from 'node:test';
import { dice, Floor, follow, makeBots, meetings, play, toLog, type BotTeam } from '../src/bots.ts';
import { chance, walk } from './bots.ts';
import { readRoutes } from './read-routes.ts';

// A made-up map: 6 x 3 squares with a wall in the middle row. Place 0 is the left half, place 1 the right half.
const map = {
  cols: 6,
  rows: 3,
  outline: [0, 1, 2, 3, 4, 5, 6, 11, 12, 13, 14, 15, 16, 17],
  near: Array.from({ length: 18 }, (_, c) => (c % 6 < 3 ? 0 : 1))
}, floor = new Floor(map);

test('a place is kept until the player is out, and an old position is not trusted', () => {
  const cell = (x: number) => x;
  assert.deepEqual(walk([0, 1, 0, 9, 4, 0], cell, 21), [1, 1, 4, 4, 4, null, null, null, null]);
  assert.equal(walk([0, 1, 0], cell)[3], null);
});
test('bots walk around walls', () => {
  assert.equal(floor.apart(1, 13), 1 + 1 + 2);
  const path = follow(floor, 1, [{ t: 0, cell: 13 }]);
  assert.equal(path.at(-1), 13);
  assert.ok(path.every((c) => floor.open.has(c)));
});
const round = (cells: number[], uses: { ability: string; step: number; cell: number }[]) => ({
  agent: 'killjoy',
  walk: cells,
  uses
});
const team = (logs: ReturnType<typeof round>[]): BotTeam => ({
  team: 't',
  map: 'm',
  side: 'defend',
  abilities: ['turret'],
  matches: [
    {
      id: 'a',
      date: '2026-01-01',
      foe: 'x',
      rounds: logs.length,
      players: { p: toLog(logs, map.near, () => 0) }
    }
  ]
});
test('bots copy how often a player stood somewhere and used an ability', () => {
  const left = Array(9).fill(0), right = Array(9).fill(5);
  const data = team([
    ...Array(30).fill(round(left, [{ ability: 'turret', step: -1, cell: 0 }])),
    ...Array(10).fill(round(right, []))
  ]);
  const [bot] = makeBots(data, data.matches, ['p']), roll = dice(3);
  let stayed = 0, used = 0;
  for (let i = 0; i < 2000; i++) {
    const r = play(bot, floor, map.near, roll);
    stayed += +(r.places.at(-1) === 0);
    used += r.calls.length;
  }
  assert.ok(Math.abs(stayed / 2000 - 0.75) < 0.04, `stayed ${stayed / 2000}`);
  assert.ok(Math.abs(used / 2000 - 0.75) < 0.04, `used ${used / 2000}`);
});
test('the same seed plays the same round, and a surprise happens once at its place', () => {
  const data = team([round([0, 0, 0, 0, 0, 0, 0, 0, 0], [])]), [bot] = makeBots(data, data.matches, ['p']);
  assert.deepEqual(play(bot, floor, map.near, dice(7)), play(bot, floor, map.near, dice(7)));
  const r = play(bot, floor, map.near, dice(7), { place: 1, t: 15, ability: 'turret' });
  assert.deepEqual(r.calls.map((c) => [c.boo, c.place]), [[true, 1]]);
});
test('players who are not in the chosen matches get no bot', () => {
  const d = team([round([0], [])]);
  assert.equal(makeBots(d, d.matches, ['someone else']).length, 0);
  assert.equal(makeBots(d, [], ['p']).length, 0);
});
test('a meeting counts walking distance, not distance through a wall', () => {
  assert.equal(meetings([[2, 2, 2]], [[14, 14, 14]], floor).length, 0);
  assert.deepEqual(meetings([[0, 1, 2]], [[5, 5, 5]], floor), [{ t: 1, ours: 0, theirs: 0, cell: 2 }]);
});
test('little history leans on other teams', () => {
  const league = new Map([[0, 90], [1, 10]]);
  assert.ok(chance(new Map([[1, 1]]), league, 1, 2) < 0.3);
  assert.ok(chance(new Map([[1, 80]]), league, 1, 2) > 0.8);
});
test('routes start when the round goes live and a cancelled round is dropped', async () => {
  const line = (s: number, ...events: object[]) => JSON.stringify({
    occurredAt: new Date(Date.UTC(2026, 0, 1) + s * 1000).toISOString(), events
  });
  const at = (x: number) => ({ games: [{ id: 'g', teams: [{ players: [{ id: 'p', position: { x, y: 5 } }] }] }] });

  async function* feed() {
    yield line(0, { type: 'grid-started-feed' });
    yield line(1, { type: 'game-started-round', actor: { id: 'g' }, target: { id: 'round-1' } });
    yield line(5, { type: 'x', seriesState: at(9) });
    yield line(10, { type: 'round-ended-freezetime', actor: { id: 'g' }, target: {}, seriesState: at(10) });
    yield line(13, { type: 'x', seriesState: at(30) });
    yield line(99, { type: 'x', seriesState: at(90) });
    yield line(100, { type: 'game-started-round', actor: { id: 'g' }, target: { id: 'round-2' } });
    yield line(101, { type: 'game-!started-round', actor: { id: 'g' }, target: { id: 'round-2' } });
  }

  assert.deepEqual(
    await readRoutes(feed()),
    [{ game: 'g', session: 1, round: 1, tracks: { p: [0, 10, 5, 3, 30, 5] } }]
  );
});
