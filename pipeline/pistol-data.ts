// Loads the rounds behind the pistol screen. Shared by the export and the check.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapData } from './bot-data.ts';
import { lineups, MAPS } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import type { PistolInput, PistolMap } from './pistol.ts';
import { currentRounds } from './spending.ts';
import type { SeriesResult } from './types.ts';

export function loadPistol(): PistolInput {
  const dir = join(DERIVED_DIR, 'rounds'), games = readCsv(join(DATA_DIR, 'meta/games.csv'));
  const valid = new Set(games.filter((g) => g.title === 'val' && g.session_valid
    === 'True').map((g) => `${g.game_id}|${g.session}`));
  const all = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
    join(dir, f),
    'utf8'
  )) as SeriesResult).rounds).filter((r) => valid.has(`${r.game}|${r.session}`));
  const current = currentRounds(
    all,
    games.map((g) => ({
      game_id: g.game_id,
      session: g.session,
      title: g.title,
      session_valid: g.session_valid,
      patch: g.patch
    }))
  );
  return {
    all,
    current,
    maps: Object.fromEntries(MAPS.map((m) => [m, mapData.maps[m] as unknown as PistolMap])),
    teams: Object.keys(mapData.teams),
    lineups: mapData.lineup,
    fives: lineups(all),
    numbers: new Map(games.map((g) => [g.game_id, Number(g.game_number)]))
  };
}
