// Turns routes and casts into the bots' counts. Shared by the export and the check, so both use the same bots.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MapData } from '../src/data.ts';
import { STEP, STEPS, type Use, type Walk } from '../src/bots.ts';
import { walk } from './bots.ts';
import { baseMap, cellOf, lineups, MAPS, mapVersion, publishableMap, turn, type SideName } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import type { Tracks } from './read-routes.ts';
import type { SeriesResult } from './types.ts';

export type Seen = {
  date: string;
  game: string;
  map: string;
  side: SideName;
  team: string;
  foe: string;
  round: number;
  player: string;
  agent: string;
  walk: Walk;
  uses: Use[]
};
export const mapData = JSON.parse(readFileSync(
  join(import.meta.dirname, '../public/results/map.json'),
  'utf8'
)) as MapData;

/** `only` keeps one map version and side, like `haven|defend`. */
export function loadSeen(only = ''): Seen[] {
  const games = readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
    === 'True');
  const valid = new Set(games.map((g) => `${g.game_id}|${g.session}`)),
    info = new Map(games.map((g) => [g.game_id, g])),
    dir = join(DERIVED_DIR, 'routes'),
    seen: Seen[] = [];
  if (!existsSync(dir)) throw new Error('Run npm run extract:routes first.');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
    const routes = new Map((JSON.parse(readFileSync(
      join(dir, f),
      'utf8'
    )) as Tracks[]).map((r) => [`${r.game}|${r.session}|${r.round}`, r.tracks]));
    const { rounds } = JSON.parse(readFileSync(join(DERIVED_DIR, 'rounds', f), 'utf8')) as SeriesResult;
    const mine = rounds.filter((r) => valid.has(`${r.game}|${r.session}`) && MAPS.includes(r.map) && (!only || baseMap(
        only.split('|')[0]) === r.map) && publishableMap(mapVersion(r.map, info.get(r.game)!.patch))),
      who = lineups(mine);
    for (const r of mine) {
      const map = mapVersion(r.map, info.get(r.game)!.patch),
        m = mapData.maps[map] as MapData['maps'][string] & { x0: number; y0: number },
        tracks = routes.get(`${r.game}|${r.session}|${r.round}`);
      if (!tracks || (only && only.split('|')[0] !== map)) continue;
      if (!m) throw new Error(`Missing map ${map} in map.json; run npm run export:map first.`);
      const cell = (x: number, y: number) => cellOf(turn({ x, y }), m);
      for (const side of ['attack', 'defend'] as const) if (!only || only.endsWith(side)) for (const [player, agent] of
      who.get(`${r.game}|${r[side].team}`) ?? []) {
        if (!tracks[player] || !agent) continue;
        const uses = r.casts.flatMap((c) => {
          const at = c.player === player ? cell(c.x, c.y) : null,
            step = c.t < 0 ? -1 : Math.floor(c.t / STEP);
          return at === null || step >= STEPS - 1 ? [] : [{ ability: c.ability, step, cell: at }];
        });
        seen.push({
          date: r.date,
          game: r.game,
          map,
          side,
          team: r[side].team,
          foe: r[side === 'attack' ? 'defend' : 'attack'].name,
          round: r.round,
          player,
          agent,
          walk: walk(tracks[player], cell, r.kills.find((k) => k.victim === player)?.t),
          uses
        });
      }
    }
  }
  return seen;
}
