import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zstdCompressSync } from 'node:zlib';
import { readSeries } from './read-series.ts';

// Made-up feed: no GRID data is used here.
const at = (s: number) => new Date(Date.UTC(2030, 0, 1) + s * 1000).toISOString();
const line = (s: number, ...events: object[]) => JSON.stringify({ occurredAt: at(s), events });
const pl = (id: string, items: string[] = []) => ({
  id,
  character: { id: `agent-${id}` },
  inventory: { items: items.map((i) => ({ id: i })) },
  position: { x: 5, y: 6 }
});
const start = (s: number, game: string, n: number) => line(
  s,
  { type: 'game-started-round', actor: { id: game }, target: { id: `round-${n}` } }
);
const live = (s: number, game: string, agent = 'agent-b1') => line(s, {
  type: 'round-ended-freezetime', actor: {}, target: {}, seriesState: {
    games: [
      {
        id: game, map: { name: 'testmap' }, teams: [
          { id: 'A', name: 'Alpha', side: 'attacker', loadoutValue: 100, players: [pl('a1')] },
          {
            id: 'B',
            name: 'Beta',
            side: 'defender',
            loadoutValue: 200,
            players: [{ ...pl('b1', ['operator']), character: { id: agent } }]
          }
        ]
      }
    ]
  }
});
const won = (s: number, team: string) => line(
  s,
  { type: 'team-won-round', actor: { id: team }, target: { state: { teams: [{ won: true, winType: 'x' }] } } }
);
const cast = (s: number, id: string) => line(
  s,
  {
    id,
    type: 'player-used-ability',
    actor: { id: 'b1', state: { teamId: 'B', game: { position: { x: 1, y: 2 } } } },
    target: { id: 'trap' }
  }
);

async function run(feed: string[], supplement: object[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'peekaboo-'));
  try {
    const f = join(dir, 'f.zst'), s = join(dir, 's.zst');
    writeFileSync(f, zstdCompressSync(feed.join('\n')));
    writeFileSync(s, zstdCompressSync(supplement.map((x) => JSON.stringify(x)).join('\n')));
    return await readSeries(f, s, { series: '1' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const open = line(0, { type: 'grid-started-feed', actor: {}, target: {} });

test('times set-up casts before the round goes live, and prefers the exact position', async () => {
  const { rounds } = await run(
    [open, start(0, 'g', 1), cast(10, 'c1'), live(30, 'g'), cast(35, 'c2'), won(60, 'A')],
    [{ grid_event_id: 'c1', in_grid: true, quality: 'ok', interpolated: { position: { x: 70, y: 80 } } }]
  );
  assert.deepEqual(rounds[0].casts.map((c) => [c.t, c.x, c.agent]), [[-20, 70, 'agent-b1'], [5, 1, 'agent-b1']]);
  assert.equal(rounds[0].attack.name, 'Alpha');
  assert.equal(rounds[0].winner, 'A');
  assert.equal(rounds[0].end, 30);
});
test('drops a game that was rolled back', async () => {
  const { rounds } = await run([
    open,
    start(0, 'bad', 1),
    live(30, 'bad'),
    won(60, 'A'),
    line(70, { type: 'series-!started-game', actor: {}, target: { id: 'bad' } }),
    start(80, 'good', 1),
    live(110, 'good'),
    won(140, 'B')
  ]);
  assert.deepEqual(rounds.map((r) => r.game), ['good']);
});
test('a restarted round replaces the first attempt', async () => {
  const { rounds } = await run([open, start(0, 'g', 1), live(30, 'g'), start(40, 'g', 1), live(70, 'g'), won(90, 'B')]);
  assert.equal(rounds.length, 1);
  assert.equal(rounds[0].winner, 'B');
});
test('follows the Operator until its holder dies', async () => {
  const kill = line(
    40,
    {
      type: 'player-killed-player',
      actor: { id: 'a1', state: { teamId: 'A', game: { position: { x: 0, y: 0 } } } },
      target: { id: 'b1', state: { teamId: 'B', game: { position: { x: 9, y: 9 } } } }
    }
  );
  const seen = line(
    35,
    {
      id: 'z',
      type: 'player-used-ability',
      actor: { id: 'a1', state: { teamId: 'A', game: { position: { x: 0, y: 0 } } } },
      target: { id: 'dash' },
      seriesState: { games: [{ id: 'g', teams: [{ id: 'B', players: [pl('b1')] }] }] }
    }
  );
  const { rounds } = await run([open, start(0, 'g', 1), live(30, 'g'), seen, kill, won(60, 'A')]);
  assert.deepEqual(rounds[0].operator.map((o) => [o.t, o.player, o.x]), [[5, 'b1', 5]]);
  assert.equal(rounds[0].kills[0].at!.x, 9);
});
test('a set-up cast on a new map gets the agent played on that map', async () => {
  const { rounds } = await run([
    open,
    start(0, 'g1', 1),
    live(30, 'g1', 'vyse'),
    won(60, 'A'),
    start(100, 'g2', 1),
    cast(110, 'c'),
    live(130, 'g2', 'cypher'),
    won(160, 'A')
  ]);
  assert.equal(rounds[1].casts[0].agent, 'cypher');
});
