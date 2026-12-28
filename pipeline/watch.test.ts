import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chance, playsIn, roundName, surprise, type Named } from './watch.ts';
import { advice } from '../src/advice.ts';
import type { WatchData } from '../src/data.ts';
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
test('a published round is named by its date and opponent, never by a GRID match number', () => {
  const at = { date: '2026-08-17', foe: 'A|B', number: 2, round: 14, player: '7' };
  assert.equal(roundName('round', at, 'shear'), 'round|2026-08-17|A B|2|14|7|shear');
  const dir = join(import.meta.dirname, '../public/results');
  for (const f of readdirSync(dir, { recursive: true }) as string[]) if (f.endsWith('.json')) assert.doesNotMatch(
    readFileSync(join(dir, f), 'utf8'), /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/, f);
  const { lists } = JSON.parse(readFileSync(join(dir, 'watch.json'), 'utf8')) as WatchData;
  for (const r of Object.values(lists).flat()) assert.ok(!('line' in r) && !('turn' in r));
  for (const l of Object.values(lists)) assert.equal(new Set(l.map((r) => r.id)).size, l.length);
});
test('the lists that name single rounds hold only the fields that docs/DATA.md names', () => {
  const dir = join(import.meta.dirname, '../public/results'), round = ['date', 'foe', 'number', 'round', 'won'],
    play = [...round, 'id', 'patch', 'player', 'agent', 'side', 'ability', 'place', 't', 'own', 'usual', 'others', 'games', 'chance'],
    allowed: Record<string, string[]> = { watch: [...play, 'uses', 'also', 'usualShare'], surprises: [...play, 'kind', 'gun', 'carried'], pistol: round };
  for (const [name, fields] of Object.entries(allowed)) {
    const found = new Set<string>(), look = (v: unknown): void => {
      if (Array.isArray(v)) return v.forEach(look);
      if (typeof v !== 'object' || v === null) return;
      if ('date' in v && 'round' in v) Object.keys(v).forEach((k) => found.add(k));
      else Object.values(v).forEach(look);
    };
    look(JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')));
    assert.ok(found.size, name);
    assert.deepEqual([...found].filter((k) => !fields.includes(k)), [], name);
  }
});
test('Pe\'s advice follows the results with the habit', () => {
  assert.deepEqual(
    [advice(18, 28).word, advice(10, 20).word, advice(4, 20).word],
    ['Keep it', 'Disguise it', 'Change it']
  );
});
