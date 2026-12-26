import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ANYONE, HIDE, hideSmall, makeBots, thin, type BotTeam, type League, type Log, type Typical } from '../src/bots.ts';

import type { UsualData } from '../src/data.ts';
import type { LookBackFile } from '../src/look-back-logic.ts';
import type { LiveData } from './live.ts';

const dir = join(import.meta.dirname, '../public/results/bots'),
  files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const every = (v: number[], w: number) => v.filter((_, i) => i % w === w - 1);

test('no published bot file shows a number under the limit, and a single match holds no walks', () => {
  assert.ok(files.length > 50);
  for (const f of files) {
    const x = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    let small: number[];
    if (f.startsWith('everyone-')) small = Object.values(x as League).flatMap((l) => {
      assert.deepEqual(l.uses, []);
      return [...every(l.walk, 4), ...every(l.spots, 3)];
    });
    else if (f.startsWith('agents-')) small = Object.values((x as Typical).uses).flatMap((u) => every(u, 4));
    else small = (x as BotTeam).matches.flatMap((m) => Object.values(m.players)).flatMap((l) => {
      assert.deepEqual([l.hidden, l.walk, l.spots], [true, [], []], f);
      return every(l.uses, 4);
    });
    assert.ok(small.every((n) => n >= HIDE), f);
  }
});

test('no count from a player\'s single match is 1 to 4 in the last-match, look-back and "against us" numbers', () => {
  const file = (n: string) => JSON.parse(readFileSync(join(dir, `../${n}.json`), 'utf8')),
    back = file('look-back') as LookBackFile, numbers = [
      ...Object.values(back.last).map((l) => l.n),
      ...Object.values(back.entries).flatMap((e) => e.habits.map((h) => h.after?.uses ?? null)),
      ...Object.values(file('usual') as UsualData).flatMap((u) => u.people.map((p) => p.last?.n ?? null)),
      ...Object.values((file('live') as LiveData).moves).flatMap((m) => m.map((x) => x.vs[0]))
    ];
  assert.ok(numbers.length > 100);
  assert.ok(numbers.every((n) => n === null || n === 0 || n >= HIDE));
});

const log = (uses: number[], rounds = 12): Log => ({ agent: 'killjoy', rounds, walk: [], spots: [], uses });
test('a match keeps what happened in five rounds and hides four', () => {
  // The same place twice in one part of the round counts together: 3 + 2.
  const l = hideSmall({ ...log([0, 1, 7, 3, 0, 2, 7, 2, 0, 5, 7, 4, 1, -1, 3, 4]), walk: [0, -1, 1, 12], spots: [1, 1, 12] });
  assert.deepEqual(l, { agent: 'killjoy', rounds: 12, walk: [], spots: [], uses: [0, 0, 7, 5], hidden: true });
});
test('everyone together loses small numbers but not how often an ability is used', () => {
  assert.deepEqual(thin(log([0, 1, 7, 45, 0, 2, 7, 45, 0, 5, 1, 4, 0, 6, 1, 4], 200)).uses, [0, 1, 7, 49, 0, 2, 7, 49]);
});
test('hidden parts are filled with what the agent usually does, never more than the rounds played', () => {
  const league: League = { killjoy: { ...log([], 100), walk: [0, -1, 0, 100], spots: [0, 0, 100] } },
    typical: Typical = { abilities: ['alarm', 'turret'], uses: { killjoy: [0, 1, 2, 50, 1, -1, 7, 40, 1, -1, 3, 20] } };
  const team = (l: Log): BotTeam => ({
    team: 't', map: 'm', side: 'defend', abilities: ['turret'],
    matches: [{ id: 'a', date: '2026-01-01', foe: 'x', rounds: l.rounds, players: { p: l } }]
  });
  const make = (l: Log, lg = league) => {
    const [b] = makeBots(team(l), team(l).matches, ['p'], lg, {}, typical);
    return Object.fromEntries(b.abilities.map((a, i) => [a, b.uses[i].map(([s, p, n]) => [s, p, Math.round(n * 100) / 100])]));
  };
  // Turret at place 7 in 8 of 12 rounds is known. The other 4 rounds are shared like everyone's: 20 at place 3, 40 without it.
  assert.deepEqual(make(hideSmall(log([0, -1, 7, 8]))), { turret: [[-1, 7, 8], [-1, 3, 1.33]], alarm: [[1, 2, 6]] });
  // A small number changes nothing, so it cannot be read back.
  assert.deepEqual(make(hideSmall(log([0, -1, 3, 4]))), make(hideSmall(log([]))));
  // Rounds that a user adds stay exact.
  assert.deepEqual(make(log([0, -1, 3, 4])), { turret: [[-1, 3, 4]] });
  // An agent that few people play walks like everyone.
  const [b] = makeBots(team(hideSmall(log([]))), team(hideSmall(log([]))).matches, ['p'], { [ANYONE]: league.killjoy });
  assert.equal(b.at[0].size, 1);
});
