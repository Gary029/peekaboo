import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { zstdCompressSync } from 'node:zlib';
import { readGear, readGearFile } from './read-gear.ts';

// Made-up feeds only: no GRID data is used here.
const at = (s: number) => new Date(Date.UTC(2030, 0, 1) + s * 1000).toISOString();
const line = (s: number, ...events: object[]) => JSON.stringify({ occurredAt: at(s), events });
const event = (type: string, actor = '', target = '') => ({ type, actor: { id: actor }, target: { id: target } });
const feed = (s = 0) => line(s, event('grid-started-feed'));
const start = (s: number, game = 'g', round = 1) => line(s, event('game-started-round', game, `round-${round}`));
const rollback = (s: number, game = 'g', round = 1) => line(s, event('game-!started-round', game, `round-${round}`));
const won = (s: number) => line(s, event('team-won-round', 'A'));
const items = (...ids: string[]) => ids.map((id) => ({ id, equipped: true }));
const snapshot = (s: number, game = 'g', a = items('vandal', 'classic'), b = items('operator')) => line(s, {
  type: 'round-ended-freezetime', seriesState: {
    games: [
      { id: 'irrelevant', teams: [] }, {
        id: game, map: { name: 'haven' }, teams: [
          {
            id: 'A',
            loadoutValue: 19500,
            money: 1700,
            players: [{ id: 'a', character: { id: 'sage' }, inventory: { items: a } }]
          },
          { id: 'B', players: [{ id: 'b', inventory: { items: b } }, { id: 'quiet' }] },
        ]
      }
    ]
  },
});
const change = (s: number, type: string, player: string, item: string) => line(s, event(type, player, item));
const kill = (s: number, type: string, victim: string) => line(s, event(type, 'killer', victim));

async function* lines(values: string[]) { for (const value of values) yield value; }

const read = (values: string[]) => readGear(lines(values));

test('first raw use survives without a position, including the buy phase', async () => {
  const cast = (s: number, id: string, position?: { x: number; y: number }) => line(s, {
    id,
    type: 'player-used-ability',
    actor: { id: 'a', state: { teamId: 'A', game: { position } } },
    target: { id: 'orb' },
  });
  const [r] = await read([
    feed(),
    start(0),
    cast(10, 'first'),
    snapshot(30),
    cast(45, 'later', { x: 8, y: 9 }),
    won(60)
  ]);
  assert.deepEqual((r as unknown as { firstCasts: unknown[] }).firstCasts, [
    { eventId: 'first', at: at(10), t: -20, team: 'A', player: 'a', agent: 'sage', ability: 'orb', position: null },
  ]);
});

test('raw casts respect restarts, round and game rollback, and feed sessions', async () => {
  const cast = (s: number, id: string) => line(
    s,
    { id, type: 'player-used-ability', actor: { id: 'a', state: { teamId: 'A' } }, target: { id: 'orb' } }
  );
  const rs = await read([
    feed(),
    start(0),
    cast(1, 'restarted'),
    start(2),
    cast(3, 'kept'),
    snapshot(10),
    won(11),
    start(12, 'g', 2),
    cast(13, 'rolled-round'),
    snapshot(14),
    won(15),
    rollback(16, 'g', 2),
    start(17, 'bad'),
    cast(18, 'rolled-game'),
    snapshot(19, 'bad'),
    won(20),
    line(21, event('series-!started-game', '', 'bad')),
    feed(22),
    start(23),
    cast(24, 'session-two'),
    snapshot(25),
    won(26)
  ]);
  assert.deepEqual(
    rs.map((r) => [r.session, r.game, r.round, r.firstCasts[0].eventId]),
    [[1, 'g', 1, 'kept'], [2, 'g', 1, 'session-two']]
  );
  const noFeed = await read([start(0), cast(1, 'old'), start(2), cast(3, 'new'), snapshot(4), won(5)]);
  assert.deepEqual(noFeed.map((r) => r.firstCasts[0].eventId), ['new']);
});

test('raw relative times retain millisecond precision at band boundaries', async () => {
  const cast = (s: number, ability: string) => line(
    s,
    { id: ability, type: 'player-used-ability', actor: { id: 'a', state: { teamId: 'A' } }, target: { id: ability } }
  );
  const [r] = await read([
    feed(), start(0), cast(29.999, 'buy'), snapshot(30), cast(30, 'live'), cast(44.999, 'before15'),
    cast(45, 'at15'), cast(60, 'at30'), cast(90, 'at60'), won(100)
  ]);
  assert.deepEqual(r.firstCasts.map((c) => c.t), [-0.001, 0, 14.999, 15, 30, 60]);
});

test('supplement and feed fallback resolve only the exact first event', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'peekaboo-gear-position-'));
  try {
    const f = join(dir, 'feed.zst'), s = join(dir, 'supplement.zst');
    const cast = (sec: number, id: string, ability: string, position?: { x: number; y: number }) => line(sec, {
      id,
      type: 'player-used-ability',
      actor: { id: 'a', state: { teamId: 'A', game: { position } } },
      target: { id: ability },
    });
    writeFileSync(f, zstdCompressSync([
      feed(),
      start(0),
      cast(1, 'first', 'orb', { x: 1, y: 2 }),
      cast(2, 'later', 'orb', { x: 80, y: 90 }),
      cast(3, 'gap', 'wall'),
      cast(4, 'fallback', 'heal', { x: 6.4, y: 7.7 }),
      cast(5, 'unknown', 'boost'),
      snapshot(30),
      won(40)
    ].join('\n')));
    writeFileSync(s, zstdCompressSync([
      { grid_event_id: 'first', in_grid: true, quality: 'ok', interpolated: { position: { x: 20.2, y: 30.7 } } },
      {
        grid_event_id: 'gap',
        in_grid: true,
        quality: 'gap_exceeded',
        frame_before: { offset_ms: -10, position: { x: 2, y: 3 } },
        frame_after: { offset_ms: 20, position: { x: 9, y: 9 } }
      },
      { grid_event_id: 'fallback', in_grid: true, quality: 'missing_both' },
    ].map((x) => JSON.stringify(x)).join('\n')));
    const [r] = await readGearFile(f, s);
    assert.deepEqual(r.firstCasts.map((c) => [c.eventId, c.position, c.t]), [
      ['first', { x: 20, y: 31 }, -29],
      ['gap', { x: 2, y: 3 }, -27],
      ['fallback', { x: 6, y: 8 }, -26],
      ['unknown', null, -25],
    ]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('snapshot and subsequent pickups, drops and death record full gun inventories', async () => {
  const [round] = await read([
    feed(), start(0), change(1, 'player-pickedUp-item', 'a', 'operator'),
    snapshot(30, 'g', [...items('vandal', 'classic', 'shield', 'knife'), { id: 'ghost', equipped: false }]),
    change(31.25, 'player-pickedUp-item', 'a', 'operator'), change(32, 'player-dropped-item', 'a', 'vandal'),
    change(33, 'player-pickedUp-item', 'a', 'operator'), change(34, 'player-dropped-item', 'a', 'phantom'),
    change(35, 'player-pickedUp-item', 'a', 'spike'), kill(36, 'player-killed-player', 'a'),
    kill(37, 'player-selfkilled-player', 'b'), won(40)
  ]);
  assert.deepEqual(round.teams, { A: { loadout: 19500, money: 1700 }, B: { loadout: 0, money: 0 } });
  assert.deepEqual(round.players, {
    a: {
      start: ['classic', 'ghost', 'vandal'], changes: [
        { t: 1.3, items: ['classic', 'ghost', 'operator', 'vandal'] },
        { t: 2, items: ['classic', 'ghost', 'operator'] }, { t: 6, items: [] },
      ]
    },
    b: { start: ['operator'], changes: [{ t: 7, items: [] }] },
    quiet: { start: [], changes: [] },
  });
});

test('snapshots are independent and every gun type is included', async () => {
  const guns = [
    'classic',
    'shorty',
    'frenzy',
    'ghost',
    'sheriff',
    'stinger',
    'spectre',
    'bucky',
    'judge',
    'bulldog',
    'guardian',
    'phantom',
    'vandal',
    'marshal',
    'outlaw',
    'operator',
    'ares',
    'odin'
  ];
  const [r] = await read([
    feed(), start(0), snapshot(30, 'g', items(...guns, 'classic')), change(31, 'player-dropped-item', 'a', 'classic'),
    change(32, 'player-pickedUp-item', 'a', 'classic'), kill(33, 'player-teamkilled-player', 'a'), won(40)
  ]);
  assert.deepEqual(r.players.a.start, [...guns].sort());
  assert.deepEqual(
    r.players.a.changes.map((c) => c.items),
    [guns.filter((g) => g !== 'classic').sort(), [...guns].sort(), []]
  );
});

test('restarts and round and game rollbacks remove only the relevant session', async () => {
  const rounds = await read([
    feed(),
    start(0),
    snapshot(10),
    won(20),
    start(30),
    snapshot(40, 'g', items('judge')),
    won(50),
    start(60, 'g', 2),
    snapshot(70),
    won(80),
    rollback(90, 'g', 2),
    start(100, 'other', 1),
    snapshot(110, 'other'),
    won(120),
    line(130, event('series-!started-game', '', 'other')),
    feed(140),
    start(150),
    snapshot(160, 'g', items('sheriff')),
    won(170),
    line(180, event('series-!started-game', '', 'g'))
  ]);
  assert.deepEqual(rounds.map((r) => [r.session, r.game, r.round, r.players.a.start]), [[1, 'g', 1, ['judge']]]);
});

test('only completed rounds with a freezetime snapshot survive, including a reversed win', async () => {
  const rounds = await read([
    feed(), start(0), snapshot(10), won(20), line(21, event('team-!won-round', 'A')),
    start(30, 'g', 2), won(40), start(50, 'g', 3), snapshot(60), start(70, 'g', 4), snapshot(80), won(90)
  ]);
  assert.deepEqual(rounds.map((r) => r.round), [4]);
});

test('processes multiple events in order and keeps a live game when another is rolled back', async () => {
  const [r] = await read([
    feed(), start(0), snapshot(10), line(
      12,
      event('player-dropped-item', 'a', 'vandal'),
      { type: 'clock-updated' },
      event('player-pickedUp-item', 'a', 'operator'),
      event('series-!started-game', '', 'other'),
      event('player-pickedUp-item', 'a', 'judge')
    ),
    kill(13, 'player-selfkilled-player', 'a'), kill(14, 'player-selfkilled-player', 'a'), won(15)
  ]);
  assert.deepEqual(r.players.a.changes, [
    { t: 2, items: ['classic'] }, { t: 2, items: ['classic', 'operator'] },
    { t: 2, items: ['classic', 'judge', 'operator'] }, { t: 3, items: [] },
  ]);
});

test('worker streams compressed input, filters series by MAPS and skips existing files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'peekaboo-gear-'));
  try {
    const data = join(dir, 'data'), derived = join(dir, 'derived');
    mkdirSync(join(data, 'val'), { recursive: true });
    mkdirSync(join(derived, 'rounds'), { recursive: true });
    mkdirSync(join(derived, 'gear'), { recursive: true });
    writeFileSync(
      join(data, 'val', 'series.csv'),
      'series_id,file\n1,val/1.zst\n2,val/2.zst\n3,val/3.zst\n4,val/4.zst\n'
    );
    for (const id of ['1', '2', '3', '4']) {
      writeFileSync(
        join(data, 'val', `${id}.zst`),
        zstdCompressSync([feed(), start(0), snapshot(30), won(40)].join('\n'))
      );
      writeFileSync(
        join(derived, 'rounds', `${id}.json`),
        JSON.stringify({ series: id, rounds: [{ map: id === '2' ? 'ascent' : 'haven' }] })
      );
    }
    writeFileSync(join(derived, 'gear', '3.json'), 'already here');
    const run = spawnSync(
      process.execPath,
      ['pipeline/gear.ts', '--only', '1,2,3'],
      {
        cwd: join(import.meta.dirname, '..'),
        env: { ...process.env, STL_DATA_DIR: data, PEEKABOO_DERIVED_DIR: derived, WORKERS: '2' },
        encoding: 'utf8'
      }
    );
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(
      JSON.parse(readFileSync(join(derived, 'gear', '1.json'), 'utf8')),
      {
        schemaVersion: 2,
        series: '1',
        rounds: [
          {
            game: 'g',
            session: 1,
            round: 1,
            teams: { A: { loadout: 19500, money: 1700 }, B: { loadout: 0, money: 0 } },
            players: {
              a: { start: ['classic', 'vandal'], changes: [] },
              b: { start: ['operator'], changes: [] },
              quiet: { start: [], changes: [] }
            },
            timingVersion: 1,
            startedAt: at(0),
            liveAt: at(30),
            roster: { a: { team: 'A', agent: 'sage' }, b: { team: 'B', agent: '' }, quiet: { team: 'B', agent: '' } },
            firstCasts: []
          }
        ]
      }
    );
    assert.equal(readFileSync(join(derived, 'gear', '3.json'), 'utf8'), 'already here');
    assert.throws(() => readFileSync(join(derived, 'gear', '2.json')));
    assert.throws(() => readFileSync(join(derived, 'gear', '4.json')));
    const refresh = spawnSync(
      process.execPath,
      ['pipeline/gear.ts', '--only', '1,3', '--refresh'],
      {
        cwd: join(import.meta.dirname, '..'),
        env: { ...process.env, STL_DATA_DIR: data, PEEKABOO_DERIVED_DIR: derived, WORKERS: '1' },
        encoding: 'utf8'
      }
    );
    assert.notEqual(refresh.status, 0);
    assert.equal(readFileSync(join(derived, 'gear', '3.json'), 'utf8'), 'already here');
    assert.equal(JSON.parse(readFileSync(join(derived, 'gear', '1.json'), 'utf8')).schemaVersion, 2);
    writeFileSync(join(derived, 'gear', '3.json'), JSON.stringify({ series: '3', rounds: [{ unrelated: true }] }));
    const invalid = spawnSync(
      process.execPath,
      ['pipeline/gear.ts', '--only', '3', '--refresh'],
      {
        cwd: join(import.meta.dirname, '..'),
        env: { ...process.env, STL_DATA_DIR: data, PEEKABOO_DERIVED_DIR: derived, WORKERS: '1' },
        encoding: 'utf8'
      }
    );
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /unrecognized gear extract/);
    writeFileSync(join(derived, 'gear', '3.json'), JSON.stringify({ series: '3', rounds: [] }));
    const again = spawnSync(
      process.execPath,
      ['pipeline/gear.ts', '--only', '3', '--refresh'],
      {
        cwd: join(import.meta.dirname, '..'),
        env: { ...process.env, STL_DATA_DIR: data, PEEKABOO_DERIVED_DIR: derived, WORKERS: '1' },
        encoding: 'utf8'
      }
    );
    assert.equal(again.status, 0, again.stderr);
    assert.equal(JSON.parse(readFileSync(join(derived, 'gear', '3.json'), 'utf8')).schemaVersion, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('worker reports missing series and refuses to write extracts inside the repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'peekaboo-gear-'));
  try {
    const data = join(dir, 'data'), derived = join(dir, 'derived'), cwd = join(import.meta.dirname, '..');
    mkdirSync(join(data, 'val'), { recursive: true });
    mkdirSync(join(derived, 'rounds'), { recursive: true });
    writeFileSync(join(data, 'val', 'series.csv'), 'series_id,file\n');
    writeFileSync(join(derived, 'rounds', '1.json'), '{"rounds":[{"map":"haven"}]}');
    const env = { ...process.env, STL_DATA_DIR: data, PEEKABOO_DERIVED_DIR: derived, WORKERS: '1' };
    const missing = spawnSync(process.execPath, ['pipeline/gear.ts'], { cwd, env, encoding: 'utf8' });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /series not found/);
    assert.throws(() => readFileSync(join(derived, 'gear', '1.json')));
    const inside = spawnSync(
      process.execPath,
      ['pipeline/gear.ts'],
      { cwd, env: { ...env, PEEKABOO_DERIVED_DIR: cwd }, encoding: 'utf8' }
    );
    assert.notEqual(inside.status, 0);
    assert.match(inside.stderr, /outside the repository/);
    const invalid = spawnSync(
      process.execPath,
      ['pipeline/gear.ts'],
      { cwd, env: { ...env, WORKERS: '0' }, encoding: 'utf8' }
    );
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /WORKERS/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
