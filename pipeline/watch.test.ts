import test from 'node:test';
import assert from 'node:assert/strict';
import { chance, moments, playsIn, surprise, winLine, winTable, type Named } from './watch.ts';
import { advice } from '../src/advice.ts';
import type { Cast, Kill, Round } from './types.ts';

// Made-up rounds: no GRID data is used here.
const cast = (t: number, player: string, ability: string, x = 50, team = 'D'): Cast => ({
  t,
  team,
  player,
  agent: 'cypher',
  ability,
  x,
  y: 50
});
const kill = (t: number, victimTeam: string): Kill => ({
  t,
  killer: 'k',
  killerTeam: 'x',
  victim: 'v',
  victimTeam,
  at: null,
  from: null
});
const round = (over: Partial<Round> = {}): Round => ({
  series: 's',
  session: 1,
  game: 'g',
  map: 'm',
  date: '2030-01-01',
  round: 1,
  attack: { team: 'A', name: 'A', loadout: 0, agents: [] },
  defend: { team: 'D', name: 'D', loadout: 0, agents: [] },
  winner: 'A',
  winType: null,
  plant: null,
  end: 60,
  kills: [],
  casts: [],
  operator: [], ...over
});
const named: Named = { map: 'm', grid: { x0: 0, y0: 0, cell: 100, cols: 2, rows: 1 }, near: [0, 1], rounds: [] };

test('chances add up to one, and a place nobody used still gets a little', () => {
  const own = [10, 5, 0], all = [50, 30, 0], p = own.map((v, i) => chance(v, 15, all[i], 80, 3));
  assert.ok(Math.abs(p.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(p[2] > 0 && p[2] < 0.01);
  assert.equal(surprise(0.25), 2);
});
test('a play is the first use up to 20 s, and smokes on attack are left out', () => {
  const r = round({
    casts: [
      cast(5, 'd', 'trapwire', 150),
      cast(-10, 'd', 'trapwire', 50),
      cast(21, 'd', 'spycam'),
      cast(3, 'a', 'dark-cover', 50, 'A'),
      cast(3, 'a', 'trapwire', 50, 'A')
    ]
  });
  assert.deepEqual(
    playsIn(r, named).map((p) => [p.player, p.ability, p.place, p.t]),
    [['d', 'trapwire', 0, -10], ['a', 'trapwire', 0, 3]]
  );
});
test('players alive follow the kills, and kills after the end are ignored', () => {
  const r = round({ kills: [kill(30, 'A'), kill(10, 'D'), kill(70, 'D')], plant: { t: 20, x: 0, y: 0 } });
  assert.deepEqual(
    moments(r).map((m) => [m.t, m.attack, m.defend, m.planted]),
    [[0, 5, 5, false], [10, 5, 4, false], [20, 5, 4, true], [30, 4, 4, true]]
  );
});
test('the line is seen from one side and ends on the result', () => {
  const a = round({ kills: [kill(10, 'D')] }), b = round({ winner: 'D' }), table = winTable([a, b]);
  assert.deepEqual(table.get('5|5|false'), [1, 2]);
  assert.deepEqual(winLine(a, table, 'attack'), [[0, 0.5], [10, 0.67], [60, 1]]);
  assert.deepEqual(winLine(a, table, 'defend'), [[0, 0.5], [10, 0.33], [60, 0]]);
});
test('Pe\'s advice follows the results with the habit', () => {
  assert.deepEqual(
    [advice(18, 28).word, advice(10, 20).word, advice(4, 20).word],
    ['Keep it', 'Disguise it', 'Change it']
  );
});
