// Writes public/results/look-back.json: for each opponent and map in the app, its latest match there next to the habits
// Peekaboo would have listed the day before. Counts, the match date and the team's name only.
// Usage: npm run export:look-back
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { forMap, MAPS, publishableMap, turn } from './map-counts.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import { lookBack, newest } from './look-back.ts';
import { findHabits } from '../src/cards.ts';
import { CLOUD9_GC, type MapData } from '../src/data.ts';
import type { Grid } from './map-counts.ts';
import { MIN_AFTER, type LookBackEntry, type LookBackFile } from '../src/look-back-logic.ts';
import type { Round, SeriesResult } from './types.ts';

const OUT = join(import.meta.dirname, '../public/results/look-back.json');
const app = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8')) as MapData;
const games = readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid === 'True');
const valid = new Set(games.map((g) => `${g.game_id}|${g.session}`)),
  patch = new Map(games.map((g) => [g.game_id, g.patch]));
const dir = join(DERIVED_DIR, 'rounds');
const everywhere: Round[] = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => valid.has(`${r.game}|${r.session}`)));
const players = Object.fromEntries(readCsv(join(DATA_DIR, 'meta/rosters.csv')).filter((r) => r.title
  === 'val').map((r) => [r.player_id, r.player_name]));

const entries: Record<string, LookBackEntry> = {}, last: LookBackFile['last'] = {}, rows: Record<string, string | number>[] = [];
for (const map of MAPS) {
  // Only the current version of the map: old Lotus and old Pearl rounds never join the current ones.
  const rounds = everywhere.filter((r) => r.map === map).map((r) => forMap(r, patch.get(r.game)!)).filter((r) => r.map
    === map && publishableMap(r.map));
  const places = PLACES[map].map(turn), names = PLACES[map].map((p) => p.name);
  // Today's habits use the app's own map squares, so the numbers match the ones on screen.
  const m = app.maps[map] as MapData['maps'][string] & Grid;
  for (const team of Object.keys(app.teams)) for (const h of findHabits(app, team, map)) {
    const l = newest(rounds, { g: m, near: m.near }, h);
    if (l) last[h.id] = l;
  }
  for (const team of Object.keys(app.teams).filter((t) => t !== CLOUD9_GC)) {
    const e = lookBack(rounds, everywhere, team, map, places, names, players, [...PLACED]);
    if (!e) continue;
    entries[`${team}|${map}`] = e;
    const words = e.habits.map((h) => h.word);
    rows.push({
      team: e.opponent,
      map,
      date: e.date,
      habits: e.habits.length,
      'came back': words.filter((w) => w === 'Came back').length,
      'did not': words.filter((w) => w === 'Did not').length,
      'not tested': words.filter((w) => w === 'Not tested').length
    });
  }
}
const file: LookBackFile = { minAfter: MIN_AFTER, entries, last };
const text = JSON.stringify(file);
if (text.length > 100_000) throw new Error(`look-back.json would be ${text.length} bytes, over 100 KB`);
writeFileSync(OUT, text);
console.table(rows);
console.log(`${Object.keys(last).length} of today's habits have a last match`);
const sum = (k: string) => rows.reduce((s, r) => s + Number(r[k]), 0);
console.log(`Wrote ${OUT}: ${(text.length
  / 1024).toFixed(1)} KB, ${rows.length} match-ups, ${sum('habits')} habits: ${sum('came back')} came back, ${sum(
  'did not')} did not, ${sum('not tested')} not tested`);
