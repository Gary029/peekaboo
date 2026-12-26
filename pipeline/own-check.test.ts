import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { MapData } from '../src/data.ts';
import { findHabits } from '../src/cards.ts';
import { checkHabits, checkSites } from '../src/own-check.ts';
import { readRounds, type Note } from '../src/own-rounds.ts';
import { PARTS, type SiteModel } from '../src/site-model.ts';

const read = (f: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../public/results', f), 'utf8'));
const d = read('map.json') as MapData,
  signs = read('live.json').signs,
  head = 'date,team,against,map,side,round,player,agent,second,place,ability,planted,died\n';
const notes = (rows: string[], h = head) => {
  const n: Note[] = [];
  readRounds(h + rows.join('\n'), d, n);
  return n;
};
const row = (o: {
  round?: number;
  team?: string;
  side?: string;
  player?: string;
  second: number;
  place: string;
  ability?: string;
  planted?: string;
  died?: string
}) => `2026-12-20,${o.team ?? 'Night Owls'},${o.team === 'Day Owls' ? 'Night Owls' : 'Day Owls'},Haven,${o.side
?? 'attack'},${o.round ?? 1},${o.player ?? 'Ann'},omen,${o.second},${o.place},${o.ability ?? ''},${o.planted
?? ''},${o.died ?? ''}`;
// A made-up model: every different ability near a site speaks for that site.
const model = {
  haven: Object.fromEntries([15, 25, 35, 45].map((t) => [
    t,
    {
      letters: ['A', 'B', 'C'],
      w: [0, 1, 2].map((s) => Array.from({ length: 3 * PARTS + 1 }, (_, i) => (i === s * PARTS + 1 ? 3 : 0)))
    }
  ]))
} as SiteModel;

test('Boo is asked only before the plant, and only knows what was noted by then', () => {
  const r = checkSites(notes([
    row({ second: 0, place: 'Attacker spawn', planted: 'A 38' }),
    row({ second: 20, place: 'A Lobby', ability: 'smoke' }),
    row({ second: 40, place: 'C Site', ability: 'flash' })
  ]), d, model, signs);
  assert.deepEqual(
    r.rounds[0].said.map((s) => [s.t, s.seen, s.site, s.right]),
    [[15, false, null, false], [25, true, 'A', true], [35, true, 'A', true]]
  );
  assert.deepEqual([r.named, r.right, r.open, r.blind], [2, 2, 0, 1]);
});
test('a wrong answer counts as wrong, an even one as open', () => {
  const wrong = checkSites(
    notes([row({ second: 5, place: 'C Lobby', ability: 'smoke', planted: 'A 20' })]),
    d,
    model,
    signs
  );
  assert.deepEqual([wrong.named, wrong.right], [1, 0]);
  const even = checkSites(notes([
    row({ second: 5, place: 'C Lobby', ability: 'smoke', planted: 'A 20' }),
    row({ second: 6, place: 'A Lobby', ability: 'flash' })
  ]), d, model, signs);
  assert.deepEqual([even.named, even.open], [0, 1]);
});
test('rounds without a plant are left out, and defenders\' abilities are not signs', () => {
  assert.equal(checkSites(
    notes([row({ second: 5, place: 'A Lobby', ability: 'smoke' })]),
    d,
    model,
    signs
  ).rounds.length, 0);
  const r = checkSites(notes([
    row({ second: 0, place: 'Attacker spawn', planted: 'A 20' }),
    row({ team: 'Day Owls', side: 'defence', player: 'Bo', second: 5, place: 'A Site', ability: 'smoke' })
  ]), d, model, signs);
  assert.deepEqual([r.rounds.length, r.blind], [1, 1]);
});
test('without the trained model the plain counts are checked', () => {
  const r = checkSites(
    notes([row({ second: 5, place: 'A Lobby', ability: 'smoke', planted: 'A 20' })]),
    d,
    null,
    signs
  );
  assert.equal(r.rounds[0].said[0].seen, true);
  assert.equal(r.named + r.open, 1);
});
test('a plant is a site of the map and a second, the same for the whole round', () => {
  assert.throws(() => notes([row({ second: 5, place: 'A Lobby', planted: 'D 20' })]), /Line 2: write planted/);
  assert.throws(() => notes([row({ second: 5, place: 'A Lobby', planted: 'A' })]), /write planted/);
  assert.throws(() => notes([
    row({ second: 5, place: 'A Lobby', planted: 'A 20' }),
    row({ second: 6, place: 'A Lobby', planted: 'B 20' })
  ]), /already has another plant/);
});
test('a listed habit comes back, does not, or is not tested', () => {
  const [team, h] = Object.keys(d.teams).flatMap((t) => findHabits(d, t, 'haven').slice(0, 1).map((x) => [
    t,
    x
  ] as const))[0], place = d.maps.haven.places[h.place].name, side = h.side === 'attack' ? 'attack' : 'defence';
  const word = (rounds: number, uses: number) => checkHabits(
    d,
    readRounds(head + Array.from(
      { length: rounds },
      (_, i) => `2026-12-20,${d.teams[team]},Day Owls,Haven,${side},${i
      + 1},${d.players[h.player]},${h.agent},5,${place},${i < uses ? h.ability : ''},,`
    ).join('\n'), d)
  ).find((x) => x.habit.id === h.id)!;
  assert.equal(word(8, 8).word, 'Came back');
  assert.deepEqual(word(8, 8).after, { uses: 8, rounds: 8 });
  assert.equal(word(8, 0).word, 'Did not');
  assert.equal(word(3, 3).word, 'Not tested');
});

test('noted positions count for five seconds, and not after a death', () => {
  const crowds = { haven: Object.fromEntries([15, 25, 35, 45].map((t) => [t, { A2: { A: 90, B: 5, C: 5 } }])) },
    two = (second: number, died = '') => ['Ann', 'Bob'].map((player) => row({
      player,
      second,
      place: 'A Lobby',
      planted: 'A 20',
      died: player === 'Bob' ? died : ''
    }));
  const said = (rows: string[]) => checkSites(notes(rows), d, null, signs, crowds).rounds[0].said[0];
  assert.deepEqual([said(two(12)).site, said(two(12)).right], ['A', true]);
  assert.equal(said(two(9)).seen, false);
  assert.equal(said(two(12, 'yes')).site, null);
});
