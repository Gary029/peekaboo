import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { BotTeam } from '../src/bots.ts';
import type { MapData } from '../src/data.ts';
import { merge, readRounds } from '../src/own-rounds.ts';

// A made-up map with two places, side by side.
const d = {
  teams: { 1: 'Us', 2: 'Them' },
  players: { 77: 'Ann' },
  maps: {
    haven: {
      name: 'Haven',
      cols: 4,
      rows: 1,
      outline: [0, 1, 2, 3],
      near: [0, 0, 1, 1],
      places: [
        { name: 'A Site', kind: 'site', col: 1, row: 0.5 },
        { name: 'Mid Doors', kind: 'area', col: 3, row: 0.5 }
      ]
    }
  }
} as unknown as MapData;
const head = 'date,team,against,map,side,round,player,agent,second,place,ability\n';
test('own rounds become the same counts, and a known player keeps their number', () => {
  const [t] = readRounds(
    `${head}2026-12-20,us,Scrim,haven,Defence,1,ann,KAY/O,-5,A site,ZERO point\n2026-12-20,us,Scrim,haven,Defence,1,ann,KAY/O,10,mid doors,\n`,
    d
  ), log = t.matches[0].players[77];
  assert.deepEqual([t.team, t.side, t.abilities, log.agent, log.rounds], ['1', 'defend', ['zero-point'], 'kay/o', 1]);
  assert.deepEqual(log.uses, [0, -1, 0, 1]);
  assert.deepEqual(log.walk.slice(0, 12), [0, -1, 0, 1, 1, 0, 0, 1, 2, 0, 1, 1]);
});
test('a mistake names its line and what is allowed', () => {
  assert.throws(() => readRounds('date,team\n', d), /columns/);
  assert.throws(
    () => readRounds(`${head}2026-12-20,us,x,haven,attack,1,ann,omen,5,Moon,`, d),
    /Line 2: the place "Moon".*A Site, Mid Doors/
  );
  assert.throws(
    () => readRounds(`${head}20-12-2026,us,x,haven,attack,1,ann,omen,5,A Site,`, d),
    /Line 2: write the date/
  );
  assert.throws(() => readRounds(head, d), /No rounds/);
});
test('map errors list current maps from the results, not old versions', () => {
  const haven = d.maps.haven,
    maps = {
      haven,
      split: { ...haven, name: 'Split' },
      pearl: { ...haven, name: 'Pearl' },
      'lotus-before-12.05': { ...haven, name: 'old Lotus' }
    };
  assert.throws(
    () => readRounds(`${head}2026-12-20,us,x,unknown,attack,1,ann,omen,5,A Site,`, { ...d, maps }),
    /the map must be one of: Haven, Split, Pearl\./
  );
  assert.equal(readRounds(
    `${head.trimEnd()},patch\n2026-12-20,us,x,Pearl,attack,1,ann,omen,5,A Site,,11.08`,
    { ...d, maps }
  )[0].map, 'pearl');
});
test('own matches join the published ones, newest first, with ability numbers matched by name', () => {
  const base: BotTeam = {
    team: '1',
    map: 'haven',
    side: 'defend',
    abilities: ['turret'],
    matches: [{ id: 'a', date: '2026-01-01', foe: 'x', rounds: 1, players: {} }]
  };
  const m = merge(
    base,
    readRounds(`${head}2026-12-20;us`.replaceAll(';', ',') + ',s,haven,defence,1,ann,omen,3,A Site,smoke', d)
  );
  assert.deepEqual(
    [m.matches.map((x) => x.date), m.abilities, m.matches[0].players[77].uses],
    [['2026-12-20', '2026-01-01'], ['turret', 'smoke'], [1, 0, 0, 1]]
  );
});
test('the example file can be read', () => {
  const real = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8'));
  assert.equal(readRounds(
    readFileSync(join(import.meta.dirname, '../public/example-rounds.csv'), 'utf8'),
    real
  )[0].matches[0].rounds, 10);
});
