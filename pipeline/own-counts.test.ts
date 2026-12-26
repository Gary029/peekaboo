import assert from 'node:assert/strict';
import test from 'node:test';
import { dice, type BotTeam } from '../src/bots.ts';
import { findHabits } from '../src/cards.ts';
import type { MapData, Row } from '../src/data.ts';
import { withOwn } from '../src/own-counts.ts';
import { readRounds } from '../src/own-rounds.ts';
import { addRound, emptyCounts, lineups, summarise } from './map-counts.ts';
import type { Round } from './types.ts';

const head = 'date,team,against,map,side,round,player,agent,second,place,ability\n';
const data = (): MapData => ({
  minRounds: 15,
  bands: [],
  placed: ['trap'],
  spans: {},
  rounds: {},
  agentRounds: {},
  playerRounds: {},
  abilities: [],
  operator: [],
  teams: { a: 'Alpha', b: 'Bravo' },
  players: {},
  lineup: { a: ['p0'], b: ['p0'] },
  maps: {
    m: {
      name: 'Map', label: 'Map', cell: 1, cols: 2, rows: 1, outline: [0, 1], near: [0, 1], next: [-1, -1], places: [
        { name: 'Left', kind: 'area', col: 0.5, row: 0.5 }, { name: 'Right', kind: 'area', col: 1.5, row: 0.5 },
      ]
    }
  },
  league: {},
});
const sortedRows = (rows: Row[]) => [...rows].sort((a, b) => a.slice(0, 6).join('|').localeCompare(b.slice(0, 6).join(
  '|')));

test('200 seeded made-up cases agree with the independent map-counting pipeline', () => {
  const roll = dice(42819), pick = (n: number) => Math.floor(roll() * n);
  for (let trial = 0; trial < 200; trial++) {
    const d = data(), saved = structuredClone(d), records: Round[] = [], lines: string[] = [];
    for (let match = 0; match < 1 + pick(3); match++) {
      const team = pick(2) ? 'a' : 'b',
        name = d.teams[team],
        side = pick(2) ? 'attack' : 'defend',
        date = `2030-01-0${match + 1}`;
      const players = Array.from(
        { length: 1 + pick(3) },
        (_, p) => ({ player: `p${p}`, agent: pick(2) ? 'cypher' : 'omen' })
      );
      for (let number = 1, n = 1 + pick(5); number <= n; number++) {
        const s = { team, name, loadout: 0, agents: players.map((p) => p.agent) },
          other = { team: 'other', name: 'Other', loadout: 0, agents: [] };
        const r: Round = {
          series: 's',
          session: 1,
          game: `g${match}`,
          map: 'm',
          date,
          round: number,
          attack: side === 'attack' ? s : other,
          defend: side === 'defend' ? s : other,
          winner: null,
          winType: null,
          plant: null,
          end: null,
          casts: [],
          operator: [],
          kills: []
        };
        for (const p of players) {
          const count = pick(4);
          if (!count) lines.push(`${date},${name},Scrim,Map,${side},${number},${p.player},${p.agent},0,Left,`);
          for (let i = 0; i < count; i++) {
            const cell = pick(2), ability = pick(2) ? 'trap' : 'smoke', second = pick(3) === 0 ? 50 : i * 5;
            lines.push(`${date},${name},Scrim,Map,${side},${number},${p.player},${p.agent},${second},${cell
              ? 'Right'
              : 'Left'},${ability}`);
            r.casts.push({ ...p, team, ability, t: second, x: cell + 0.5, y: 0.5 });
          }
        }
        records.push(r);
      }
    }
    const played = lineups(records);
    // Quiet players are still in the match line-up, just as in the export.
    for (const r of records) {
      const side = r.attack.team === 'other' ? r.defend : r.attack;
      const dateLines = lines.filter((line) => line.startsWith(`${r.date},${side.name},`));
      const who = played.get(`${r.game}|${side.team}`) ?? new Map<string, string>();
      for (const line of dateLines) {
        const cols = line.split(',');
        who.set(cols[6], cols[7]);
      }
      played.set(`${r.game}|${side.team}`, who);
    }
    const counts = emptyCounts();
    for (const r of records) addRound(
      counts,
      r,
      { x0: 0, y0: 0, cell: 1, cols: 2, rows: 1 },
      new Set(['a', 'b']),
      played
    );
    const totals = (m: typeof counts.rounds) => Object.fromEntries([...m].map(([key, p]) => [
      key,
      [p.rounds, p.games.size]
    ]));
    const rows = [...counts.abilities].map(([key, cells]) => {
      const s = summarise(cells, [0, 1]);
      return [...key.split('|'), s.cells, s.places, s.total] as Row;
    });
    const league: MapData['league'] = {};
    for (const row of rows) {
      const [, map, side, , agent, ability, , places] = row, key = `${map}|${side}|${agent}|${ability}`;
      const entry = league[key] ??= {
        rounds: [...counts.agentRounds].filter(([k]) => {
          const p = k.split('|');
          return p[1] === map && p[2] === side && p[3] === agent;
        }).reduce((n, [, v]) => n + v.rounds, 0), places: []
      };
      const p = new Map<number, number>();
      for (let i = 0; i < entry.places.length; i += 2) p.set(entry.places[i], entry.places[i + 1]);
      for (let i = 0; i < places.length; i += 3) p.set(places[i], (p.get(places[i]) ?? 0) + places[i + 1]);
      entry.places = [...p].sort((a, b) => a[0] - b[0]).flat();
    }
    const result = withOwn(d, readRounds(head + lines.join('\n'), d));
    assert.deepEqual(result.rounds, totals(counts.rounds), `rounds case ${trial}`);
    assert.deepEqual(result.agentRounds, totals(counts.agentRounds), `agents case ${trial}`);
    assert.deepEqual(result.playerRounds, totals(counts.playerRounds), `players case ${trial}`);
    assert.deepEqual(sortedRows(result.abilities), sortedRows(rows), `abilities case ${trial}`);
    assert.deepEqual(result.league, league, `league case ${trial}`);
    assert.deepEqual(d, saved, `input changed in case ${trial}`);
  }
});

test('no own data leaves the result unchanged; unknown teams and typos are distinct', () => {
  const d = data();
  assert.deepEqual(withOwn(d, []), d);
  const row = (team: string) => `${head}2030-01-01,${team},Scrim,Map,defend,1,p0,cypher,0,Left,trap`;
  assert.throws(() => readRounds(row('Alphaa'), d), /Alpha/);
  assert.throws(() => readRounds(row('Alpa'), d), /Alpha/);
  const own = readRounds(row('Newcomers'), d), result = withOwn(d, own);
  assert.match(own[0].team, /^own-/);
  assert.equal(result.teams[own[0].team], 'Newcomers');
});

test('line-up and habit thresholds remain in force when adding matches', () => {
  const d = data();
  d.league['m|defend|cypher|trap'] = { rounds: 50, places: [] };
  const rows = (date: string, from: number, count: number, player = 'p0') => Array.from(
    { length: count },
    (_, i) => `${date},Alpha,Scrim,Map,defend,${from + i},${player},cypher,0,Left,trap`
  );
  const first = rows('2030-01-01', 1, 15), second = rows('2030-01-02', 1, 1);
  assert.equal(findHabits(withOwn(d, readRounds(head + first.join('\n'), d)), 'a', 'm').length, 0);
  assert.equal(findHabits(withOwn(d, readRounds(head + [...first, ...second].join('\n'), d)), 'a', 'm').length, 1);
  d.lineup.a = ['someone-else'];
  assert.equal(findHabits(withOwn(d, readRounds(head + [...first, ...second].join('\n'), d)), 'a', 'm').length, 0);
});

test('existing totals merge with distinct cells, places, rounds, games and league denominators', () => {
  const d = data();
  d.maps.m.near = [0, 0, 1];
  d.rounds['a|m|defend'] = [10, 1];
  d.agentRounds['a|m|defend|cypher'] = [10, 1];
  d.playerRounds['a|m|defend|p0'] = [10, 1];
  d.playerRounds['a|m|defend|p0|cypher'] = [10, 1];
  d.abilities = [['a', 'm', 'defend', 'p0', 'cypher', 'trap', [0, 2, 1], [0, 2, 1], [2, 1]]];
  d.league =
    { 'm|defend|cypher|trap': { rounds: 100, places: [0, 20] }, 'm|defend|cypher|old': { rounds: 100, places: [] } };
  const own: BotTeam[] = [
    {
      team: 'a', map: 'm', side: 'defend', abilities: ['trap', 'new'], matches: [
        {
          id: 'one', date: '2030-01-01', foe: 'X', rounds: 2, players: {}, samples: [
            {
              round: '1',
              player: 'p0',
              agent: 'cypher',
              uses: [
                { ability: 'trap', step: 0, cell: 0 },
                { ability: 'trap', step: 1, cell: 1 },
                { ability: 'trap', step: 2, cell: 1 },
                { ability: 'trap', step: 2, cell: 2 },
                { ability: 'new', step: 2, cell: 2 }
              ]
            },
            { round: '2', player: 'p0', agent: 'cypher', uses: [] },
          ]
        },
        {
          id: 'two',
          date: '2030-01-02',
          foe: 'X',
          rounds: 1,
          players: {},
          samples: [{ round: '1', player: 'p0', agent: 'cypher', uses: [{ ability: 'trap', step: 0, cell: 1 }] }]
        },
      ]
    }
  ];
  const before = structuredClone([d, own]), result = withOwn(d, own);
  assert.deepEqual(result.rounds['a|m|defend'], [13, 3]);
  assert.deepEqual(result.agentRounds['a|m|defend|cypher'], [13, 3]);
  assert.deepEqual(result.playerRounds['a|m|defend|p0|cypher'], [13, 3]);
  assert.deepEqual(result.abilities[0].slice(6), [[0, 3, 2, 1, 2, 2, 2, 1, 1], [0, 4, 3, 1, 1, 1], [4, 3]]);
  assert.deepEqual(
    result.league,
    {
      'm|defend|cypher|trap': { rounds: 103, places: [0, 22, 1, 1] },
      'm|defend|cypher|old': { rounds: 103, places: [] },
      'm|defend|cypher|new': { rounds: 103, places: [1, 1] }
    }
  );
  assert.deepEqual([d, own], before);
});

test('a different agent in another match and late ability use are preserved', () => {
  const d = data(), lines = [
    '2030-01-01,Alpha,Scrim,Map,defend,1,p0,cypher,50,Left,trap',
    '2030-01-02,Alpha,Scrim,Map,defend,1,p0,omen,0,Right,smoke',
  ];
  const own = readRounds(head + lines.join('\n'), d), result = withOwn(d, own);
  assert.deepEqual(result.playerRounds['a|m|defend|p0|cypher'], [1, 1]);
  assert.deepEqual(result.playerRounds['a|m|defend|p0|omen'], [1, 1]);
  assert.deepEqual(result.abilities.map((r) => r[5]).sort(), ['smoke', 'trap']);
  assert.deepEqual(own[0].matches[0].players.p0.uses, []);
});

test('rebuilt maps require a patch and old rounds never enter the current map', () => {
  const d = data(), map = d.maps.m;
  d.maps = {
    lotus: { ...map, name: 'Lotus' },
    'lotus-before-12.05': { ...map, name: 'old Lotus' },
    pearl: { ...map, name: 'Pearl' }
  };
  const row = (name: string, patch: string) => `2030-01-01,Alpha,Scrim,${name},defend,1,p0,cypher,0,Left,trap,${patch}`;
  const patchedHead = head.trimEnd() + ',patch\n';
  assert.throws(() => readRounds(patchedHead + row('Lotus', ''), d), /patch/i);
  assert.equal(readRounds(patchedHead + row('Lotus', '12.04'), d)[0].map, 'lotus-before-12.05');
  assert.equal(readRounds(patchedHead + row('Lotus', '12.05'), d)[0].map, 'lotus');
  assert.throws(() => readRounds(patchedHead + row('Pearl', '11.07'), d), /old Pearl/i);
  assert.equal(readRounds(patchedHead + row('Pearl', '11.08'), d)[0].map, 'pearl');
});

test('a player counts only in rounds with a note about them', () => {
  const d = data(), own = readRounds(head + [
    '2030-01-01,Alpha,Scrim,Map,attack,1,p0,cypher,0,Left,',
    '2030-01-01,Alpha,Scrim,Map,defend,2,p1,omen,0,Left,',
  ].join('\n'), d), result = withOwn(d, own);
  assert.equal(result.playerRounds['a|m|attack|p1|omen'], undefined);
  assert.equal(result.agentRounds['a|m|defend|cypher'], undefined);
  assert.deepEqual(result.playerRounds['a|m|defend|p1|omen'], [1, 1]);
});

test('quotes, spelling, row order and two agents are handled when the file is read', () => {
  const d = data(),
    row = (
      round: number,
      player: string,
      agent: string,
      second: number,
      ability = 'trap'
    ) => `2030-01-01,Alpha,"Scrim, late",Map,defend,${round},${player},${agent},${second},Left,${ability}`;
  const own = readRounds(head + [
    row(1, 'Alex', 'cypher', 20),
    row(1, 'alex', 'cypher', 5),
    row(2, '"Alex"', 'cypher', 0)
  ].join('\n'), d), m = own[0].matches[0];
  assert.equal(m.foe, 'Scrim, late');
  assert.deepEqual(Object.keys(m.players), ['Alex']);
  assert.deepEqual(withOwn(d, own).playerRounds['a|m|defend|Alex'], [2, 1]);
  const ordered = readRounds(head + [
    row(1, 'Alex', 'cypher', 5),
    row(1, 'Alex', 'cypher', 20),
    row(2, 'Alex', 'cypher', 0)
  ].join('\n'), d);
  assert.deepEqual(m.players, ordered[0].matches[0].players);
  assert.throws(
    () => readRounds(head + [row(1, 'Alex', 'cypher', 5), row(2, 'Alex', 'omen', 5)].join('\n'), d),
    /two agents in one match/
  );
});
