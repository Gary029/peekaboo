import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ownSpawn } from '../src/cards.ts';
import { ENOUGH_HALVES, pistolCard, pistolCsv, pistolLines, pistolSay, secondRound } from '../src/pistol-logic.ts';
import { countPistol, halvesOf, usesOf, WATCH, type PistolData, type PistolMap, type PistolRow } from './pistol.ts';
import type { Round } from './types.ts';

const read = (n: string) => JSON.parse(readFileSync(new URL(`../public/results/${n}.json`, import.meta.url), 'utf8'));
const round = (n: number, winner: string | null, a = 4000, b = 4000, o: Partial<Round> = {}): Round => ({
  series: 's',
  session: 1,
  game: 'g',
  map: 'm',
  date: '2030-01-01',
  round: n,
  attack: { team: 'A', name: 'A', loadout: a, agents: [] },
  defend: { team: 'B', name: 'B', loadout: b, agents: [] },
  winner,
  winType: null,
  plant: null,
  end: 60,
  kills: [],
  casts: [],
  operator: [], ...o
});
const row = (keys: string[], o: Partial<PistolRow> = {}): PistolRow => ({
  team: 'A',
  player: 'a1',
  agent: 'x',
  map: 'm',
  side: 'attack',
  game: 'g',
  date: '2030',
  keys: new Set(keys), ...o
});

test('a half follows both teams from the pistol to round three', () => {
  const h = halvesOf([round(1, 'A'), round(2, 'B', 15000, 12000), round(3, 'B'), round(13, 'B')]);
  assert.equal(h.length, 4, 'a match that ends 13-0 keeps its second pistol');
  assert.deepEqual(h.slice(2).map((x) => [x.team, x.won, x.win2]), [['A', false, null], ['B', true, null]]);
  assert.deepEqual(
    h.slice(0, 2).map((x) => [x.team, x.won, x.gear, x.win2, x.win3]),
    [['A', true, 15000, false, false], ['B', false, 12000, true, true]]
  );
});
test('a pistol habit needs enough rounds, a high share and a clear gap', () => {
  const others = (share: number) => Array.from(
    { length: 100 },
    (_, i) => row(i < 100 * share ? ['q|1'] : [], { team: 'B', player: 'b' })
  ), mine = [row(['q|1']), row(['q|1']), row([])];
  assert.deepEqual(usesOf(mine, others(0.2)), [{ ability: 'q', place: 1, n: 2, pistols: 3, otherN: 20, others: 100 }]);
  assert.equal(usesOf(mine, others(0.5)).length, 0);
  assert.equal(usesOf(mine.slice(0, 2), others(0)).length, 0);
  assert.equal(usesOf(mine, others(0.2).slice(0, 20)).length, 0);
  assert.equal(usesOf([...mine, row([]), row([])], others(0)).length, 0);
});
test('counting keeps rounds without gear or round three out of the save and buy table', () => {
  const map = { near: [], places: [] } as unknown as PistolMap,
    fives = new Map([['g|A', new Map([['1', 'x'], ['2', 'x'], ['3', 'x']])]]);
  const run = (rounds: Round[]) => countPistol({
    all: rounds,
    current: [],
    maps: { m: map },
    teams: ['A'],
    lineups: { A: ['1', '2', '3'] },
    fives,
    numbers: new Map()
  });
  const bought = run([round(1, 'B'), round(2, 'A', 12000), round(3, 'B')]);
  assert.deepEqual(
    [bought.all.bought, bought.all.saved.halves, bought.teams.A.afterLoss],
    [{ halves: 1, win2: 1, win3: 0 }, 0, { halves: 1, bought: 1 }]
  );
  const none = run([round(1, 'B'), round(2, 'A', 0), round(3, 'B')]);
  assert.equal(none.all.bought.halves + none.all.saved.halves + none.teams.A.afterLoss.halves, 0);
  assert.equal(run([round(1, 'B'), round(2, 'B', 2000)]).all.saved.halves, 0);
});
test('the published pistol numbers add up and every text is complete', () => {
  const d = read('map'), p = read('pistol') as PistolData, check = read('pistol-check');
  assert.ok(p.all.win2 <= p.all.pistols && p.all.saved.halves + p.all.bought.halves <= p.all.pistols);
  for (const [k, s] of Object.entries(p.sides)) {
    const [team, map, side] = k.split('|') as [string, string, 'attack' | 'defend'];
    assert.equal(s.watch.length, Math.min(WATCH, s.pistols));
    assert.ok(s.watch.every((r) => (r.round === 1 || r.round === 13) && r.number > 0));
    assert.ok(Object.values(s.sites).reduce((a, b) => a + b, 0) <= s.pistols);
    for (const u of s.uses) {
      assert.ok(u.n <= u.pistols && u.pistols <= s.pistols && d.lineup[team].includes(u.player) && !ownSpawn(
        side,
        d.maps[map].places[u.place].name
      ));
      const c = pistolCard(d, map, side, u);
      assert.ok(c.title.length <= 80 && c.detail.length <= 600);
      assert.doesNotMatch(c.detail, /undefined|NaN/);
    }
    assert.equal(pistolCsv(d, s, team, map, side).trim().split('\r\n').length, s.watch.length + 1);
  }
  for (const team of Object.keys(p.teams)) for (const map of Object.keys(d.maps)) {
    for (const side of ['attack', 'defend'] as const) assert.doesNotMatch(
      JSON.stringify(pistolSay(d, p, check, team, map, side)),
      /undefined|NaN/
    );
    assert.doesNotMatch(pistolLines(d, p, team, map).join(), /undefined|NaN/);
    const own = secondRound(p, team);
    assert.ok(!own || own.halves >= ENOUGH_HALVES);
  }
});
