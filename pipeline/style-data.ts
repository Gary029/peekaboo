// Loads every supported round as playstyle marks. Shared by the export and the check.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { forMap, lineups, MAPS, publishableMap } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { marksOf, type Mark } from './styles.ts';
import type { SeriesResult } from './types.ts';

export function loadMarks(): { players: Mark[]; teams: Mark[]; fives: Map<string, Set<string>> } {
  const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
  const dir = join(DERIVED_DIR, 'rounds'), players: Mark[] = [], teams: Mark[] = [], fives = new Map<string, Set<string>>();
  for (const f of readdirSync(dir)) {
    const rounds = (JSON.parse(readFileSync(join(dir, f), 'utf8')) as SeriesResult).rounds.filter((r) => MAPS.includes(r.map) && info.has(`${r.game}|${r.session}`)).map((r) => forMap(r, info.get(`${r.game}|${r.session}`)!.patch)).filter((r) => publishableMap(r.map));
    const who = lineups(rounds); for (const [k, v] of who) fives.set(k, new Set(v.keys()));
    for (const r of rounds) { const m = marksOf(r, (t) => who.get(`${r.game}|${t}`) ?? new Map()); players.push(...m.players); teams.push(...m.teams); }
  }
  return { players, teams, fives };
}
