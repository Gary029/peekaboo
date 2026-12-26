import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { comesBack, forPlayer, standouts, type PlayerFile, type PlayerRow } from '../src/player-logic.ts';
import { different, lastAlive, lastAliveOdds, linesOf, varied } from './players.ts';
import type { Round } from './types.ts';

const five = (t: string) => new Map([1, 2, 3, 4, 5].map((n) => [`${t}${n}`, 'jett']));
const kill = (t: number, killer: string, victim: string) => ({
  t,
  killer,
  killerTeam: killer[0],
  victim,
  victimTeam: victim[0],
  at: null,
  from: null
});
const side = (team: string) => ({ team, name: team, loadout: 0, agents: [] });
const round = (o: Partial<Round>): Round => ({
  series: 's',
  session: 1,
  game: 'g',
  map: 'haven',
  date: '2026-01-01',
  round: 1,
  attack: side('A'),
  defend: side('B'),
  winner: 'A',
  winType: null,
  plant: null,
  end: 90,
  kills: [],
  casts: [],
  operator: [], ...o
});
const line = (r: Round, who: string) => linesOf(r, five).find((l) => l.who === who)!;

test('an ace is five kills by one player, and kills after the round or on a teammate do not count', () => {
  const ace = round({ kills: [1, 2, 3, 4, 5].map((n) => kill(n * 5, 'A1', `B${n}`)) });
  assert.equal(line(ace, 'A1').kills, 5);
  assert.equal(line(ace, 'B3').net, -1);
  assert.equal(
    line(round({ kills: [kill(5, 'A1', 'A2'), kill(95, 'A1', 'B1'), kill(10, 'A1', 'B2')] }), 'A1').kills,
    1
  );
});
test('the last one alive is found once, with how many opponents were left', () => {
  const kills = [kill(1, 'A1', 'B1'), ...[2, 3, 4, 5].map((n) => kill(n * 10, 'B2', `A${n}`)), kill(60, 'A1', 'B2')],
    r = round({ kills, plant: { t: 55, x: 0, y: 0 } });
  assert.deepEqual(line(r, 'A1').last, { foes: 4, planted: false, won: true });
  assert.equal(line(r, 'B2').last, null);
  assert.equal(
    line(round({ kills: [...kills, kill(70, 'A1', 'B2')] }), 'A1').last,
    null,
    'a second death means a revive'
  );
  const lost = linesOf(round({ kills, winner: 'B' }), five),
    all = [...linesOf(r, five), ...lost],
    odds = lastAliveOdds(all);
  assert.deepEqual(lastAlive(all, odds), { tries: 2, won: 1, usual: 1 });
});
test('changing places is measured in pairs and next to other teams only', () => {
  assert.equal(different([1, 1, 1]), 0);
  assert.equal(different([1, 2, 3]), 1);
  assert.equal(+different([1, 1, 2, 2]).toFixed(3), 0.667);
  const of = (who: string, team: string, place: (i: number) => number) => Array.from(
    { length: 10 },
    (_, i) => ({ who, team, date: '', like: 'x', place: place(i) })
  ), one = () => 1;
  const v = varied([
    ...of('a', 'A', (i) => i),
    ...of('b', 'B', one),
    ...of('c', 'C', one),
    ...of('d', 'D', one),
    ...of('mate', 'A', (i) => i)
  ]);
  assert.deepEqual(v.get('a'), { rounds: 10, own: 1, others: 0 });
  assert.equal(varied([...of('a', 'A', one), ...of('b', 'B', one)]).size, 0, 'too few others');
});
const row = (o: Partial<PlayerRow> = {}): PlayerRow => ({
  rounds: 300,
  matches: 20,
  type: 'Duelist',
  net: { own: 0, others: 0, gap: 0, error: 0.05, rounds: 300 },
  big: { count: 9, own: 0.03, others: 0.03, gap: 0 },
  aces: 0,
  last: { tries: 30, won: 4, usual: 4 },
  varied: { rounds: 300, own: 0.7, others: 0.7 }, ...o
});
const net = (gap: number) => ({ own: gap, others: 0, gap, error: 0.05, rounds: 300 });
test('names are given only when the numbers hold them', () => {
  const p = (name: string, o: Partial<PlayerRow> = {}) => ({ id: name, name, row: row(o) }),
    get = (l: ReturnType<typeof p>[]) => Object.fromEntries(standouts(l).map((x) => [x.key, x]));
  const flat = get([p('Ann'), p('Ben')]);
  assert.deepEqual([flat.top.who, flat.ace.who, flat.last.who, flat.varied.who], [null, null, null, null]);
  assert.match(flat.last.text, /close to normal/);
  const x = get([
    p('Ann', { net: net(0.3), aces: 1, varied: { rounds: 300, own: 0.6, others: 0.7 } }),
    p(
      'Ben',
      { net: net(0.25), last: { tries: 30, won: 12, usual: 4 }, varied: { rounds: 300, own: 0.8, others: 0.7 } }
    ),
    p('Cat', { rounds: 40, net: net(2), aces: 9 })
  ]);
  assert.deepEqual([x.top.who, x.ace.who, x.last.who, x.varied.who], ['Ann', 'Ann', 'Ben', 'Ben']);
  assert.match(x.top.text, /Close with Ben/);
  assert.match(x.ace.text, /^1 ace in/);
  assert.match(x.varied.text, /Easiest to read: Ann/);
  assert.doesNotMatch(x.last.text, /normal/);
});
test('a player always hears one good thing first, or that it is too early', () => {
  assert.equal(forPlayer(row({ rounds: 50 })), null);
  assert.match(forPlayer(row({ net: net(-0.2) }))!.good, /close to others/);
  assert.match(forPlayer(row({ net: net(-0.2) }))!.next, /died early/);
  assert.match(forPlayer(row({ net: net(0.2) }))!.good, /win more of your fights/);
});
test('the published file fits its players, and its words follow the test', () => {
  const f = JSON.parse(readFileSync(new URL('../public/results/players.json', import.meta.url), 'utf8')) as PlayerFile,
    map = JSON.parse(readFileSync(new URL('../public/results/map.json', import.meta.url), 'utf8')) as {
      lineup: Record<string, string[]>
    },
    known = new Set(Object.values(map.lineup).flat());
  for (const [id, r] of Object.entries(f.players)) {
    assert.ok(known.has(id));
    assert.ok(r.aces <= r.big.count && r.big.count <= r.rounds && r.last.won <= r.last.tries && r.last.tries
      <= r.rounds, id);
  }
  assert.ok(f.check.players >= 100);
  assert.equal(comesBack(f.check.aces), 'is close to chance');
  assert.equal(comesBack(f.check.net), 'partly comes back');
});
