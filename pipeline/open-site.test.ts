import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { guard, KNOWN, SAME, type OpenCount } from '../src/site-choice.ts';
import * as live from './live.ts';
import type { LiveData } from './live.ts';
import type { PistolMap } from './pistol.ts';
import { countOpen, nearSites } from './stand.ts';
import type { Round } from './types.ts';

const map: PistolMap = {
  x0: 0, y0: 0, cell: 1, cols: 2, rows: 1, near: [0, 1],
  places: [{ name: 'A Site', kind: 'site', col: 0, row: 0 }, { name: 'B Site', kind: 'site', col: 1, row: 0 }]
};
const round = (changes: Partial<Round> = {}): Round => ({
  series: 'series', session: 1, game: 'game', map: 'pearl', date: '2026-01-01', round: 1,
  attack: { team: 'attack', name: '', loadout: 0, agents: [] },
  defend: { team: 'defend', name: '', loadout: 0, agents: [] },
  winner: 'defend', winType: null, plant: null, end: 60, kills: [], casts: [], operator: [], ...changes
});
const row = (total: number) => Array.from({ length: total }, (_, i) => round({ round: i, end: 60 }));
const count = (mine: Round[], others: Round[], open: (r: Round) => boolean) =>
  countOpen(mine, others, map, (r) => [open(r) ? 1 : 2, 2]);

test('only living defenders and their last known position at 20 seconds count', () => {
  const tracks = { first: [0, 0.5, 0.5], second: [0, 0.5, 0.5, 21, 0.5, 1.5] },
    kill = (t: number) => ({ t, killer: null, killerTeam: null, victim: 'second', victimTeam: 'defend', at: null, from: null });
  assert.deepEqual(nearSites(tracks, ['first', 'second'], round(), map, 20), [2, 0]);
  assert.deepEqual(nearSites(tracks, ['first', 'second'], round({ kills: [kill(20)] }), map, 20), [1, 0]);
  assert.deepEqual(nearSites(tracks, ['first', 'second'], round({ kills: [kill(21)] }), map, 20), [2, 0]);
});

test('rounds ending at or before 25 seconds are excluded, but a plant does not end a round', () => {
  const mine = [
    ...row(10),
    round({ round: 0, end: 24 }),
    round({ round: 0, end: 25 }),
    round({ round: 0, end: 26, plant: { t: 15, x: 0.5, y: 0.5 } })
  ];
  const result = count(mine, row(10), (r) => r.round < 5);
  assert.deepEqual(result, { rounds: 11, sites: { 'A Site': [6, 0.5] } });
});

test('the open and held counts must each be at least five', () => {
  for (const [open, shown] of [[4, false], [5, true], [6, false]] as const) {
    const result = count(row(10), row(10), (r) => r.round < open);
    assert.equal('A Site' in result.sites, shown, `${open} open and ${10 - open} held`);
  }
});

const withOpen = (o: OpenCount) => ({ open: { 'defend|pearl': o } }) as unknown as LiveData;
test('guard requires enough rounds and identifies clearly open, held and similar sites', () => {
  const call = (rounds: number, n: number, others: number) =>
    guard(withOpen({ rounds, sites: { 'A Site': [n, others] } }), 'defend', 'pearl', 'A Site');
  assert.equal(call(19, 10, 0.4), null);
  assert.equal(guard(withOpen({ rounds: 20, sites: {} }), 'defend', 'pearl', 'A Site'), null);
  assert.equal(call(20, 15, 0.5)?.lean, 'open');
  assert.equal(call(20, 5, 0.5)?.lean, 'held');
  assert.equal(call(20, 10, 0.5)?.lean, 'same');
  assert.equal(call(20, 10, 0.401)?.lean, 'same');
  assert.equal(call(20, 10, 0.599)?.lean, 'same');
});

test('guard includes both exact ten-point limits', () => {
  const call = (n: number, others: number) =>
    guard(withOpen({ rounds: 20, sites: { 'A Site': [n, others] } }), 'defend', 'pearl', 'A Site')?.lean;
  assert.deepEqual([call(10, 0.4), call(10, 0.6)], ['open', 'held']);
});

test('the exported guard input excludes games with fewer than four of today’s five', () => {
  const today = ['one', 'two', 'three', 'four', 'five'];
  const current = [
    ...Array.from({ length: 10 }, (_, i) => round({ game: 'four', round: i })),
    ...Array.from({ length: 10 }, (_, i) => round({ game: 'five', round: i })),
    ...Array.from({ length: 10 }, (_, i) => round({ game: 'three', round: i })),
    ...Array.from({ length: 10 }, (_, i) => round({
      game: 'other', round: i, defend: { team: 'other', name: '', loadout: 0, agents: [] }
    }))
  ];
  const fives = new Map([
    ['four|defend', new Map(today.slice(0, 4).map((p) => [p, 'agent']))],
    ['five|defend', new Map(today.map((p) => [p, 'agent']))],
    ['three|defend', new Map(today.slice(0, 3).map((p) => [p, 'agent']))]
  ]);
  const input = { current, all: [], maps: { pearl: map }, lineups: { defend: today, ours: [] }, fives, teams: ['defend'] };
  let written = '';
  const modules: Record<string, unknown> = {
    'node:fs': { writeFileSync: (_path: string, text: string) => { written = text; } },
    'node:path': { join },
    '../src/data.ts': { CLOUD9_GC: 'ours' },
    './bot-data.ts': { mapData: { teams: {} } },
    './pistol-data.ts': { loadPistol: () => input },
    '../src/cards.ts': { ownSpawn: () => false },
    '../src/counters.ts': { counterOf: () => null },
    '../src/site-choice.ts': { KNOWN, SAME },
    './live.ts': {
      ...live, countAlive: () => ({ before: {}, after: {} }), countLooks: () => ({ 25: { 20: {} } }),
      countSigns: () => ({}), meetings: () => [], movesOf: () => []
    },
    './stand.ts': {
      countOpen, countSetUps: () => {}, countSites: () => ({}), countStand: () => ({}), countAlone: () => null, loadStanding: () => () => [],
      loadNear: () => (r: Round) => [r.round < 5 ? 1 : 2, 2]
    }
  };
  const source = readFileSync(join(import.meta.dirname, 'export-live.ts'), 'utf8');
  const compiled = stripTypeScriptTypes(source).replaceAll('import.meta.dirname', "'.'")
    .replace(/^import\s+\{([^}]+)\}\s+from\s+(['"][^'"]+['"]);/gm, 'const {$1} = require($2);');
  runInNewContext(compiled, { exports: {}, require: (id: string) => {
    assert.ok(id in modules, `unexpected import ${id}`);
    return modules[id];
  }, console: { log: () => {} }, Map, Object });
  const published = JSON.parse(written) as LiveData;
  assert.equal(published.open?.['defend|pearl'].rounds, 20);
  assert.equal(published.open?.['defend|pearl'].sites['A Site'][0], 10);
});