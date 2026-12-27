// Writes public/results/look-back.json: for each opponent and map in the app, its latest match there next to the habits
// Peekaboo would have listed the day before. Counts, the match date and the team's name only.
// Also habit-matches.json: each habit match by match, with the small numbers hidden (docs/DATA.md).
// Usage: npm run export:look-back
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { forMap, lineups, MAPS, publishableMap, turn } from './map-counts.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import { latestGame, lookBack, newest, perMatch } from './look-back.ts';
import { hideInList, type HabitMatches } from '../src/last-match.ts';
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

const entries: Record<string, LookBackEntry> = {}, last: LookBackFile['last'] = {}, rows: Record<string, string | number>[] = [], matches: HabitMatches = {};
for (const map of MAPS) {
  // Only the current version of the map: old Lotus and old Pearl rounds never join the current ones.
  const rounds = everywhere.filter((r) => r.map === map).map((r) => forMap(r, patch.get(r.game)!)).filter((r) => r.map
    === map && publishableMap(r.map));
  const places = PLACES[map].map(turn), names = PLACES[map].map((p) => p.name);
  // Today's habits use the app's own map squares, so the numbers match the ones on screen.
  const m = app.maps[map] as MapData['maps'][string] & Grid;
  for (const team of Object.keys(app.teams)) for (const h of findHabits(app, team, map)) {
    const latest = latestGame(rounds, team)!, five = lineups(rounds.filter((r) => r.game === latest.game)).get(`${latest.game}|${team}`),
      now = five?.get(h.player);
    const l = newest(rounds, { g: m, near: m.near }, h);
    if (l) last[h.id] = now && now !== h.agent ? { ...l, now: { agent: now, date: latest.day } } : l;
    const all = perMatch(rounds, { g: m, near: m.near }, h), total = (k: 'uses' | 'rounds') => all.reduce((s, x) => s + x[k], 0);
    // The table must add up to the number on the card, or a coach would check it against the wrong total.
    if (total('uses') !== h.n || total('rounds') !== h.rounds) throw new Error(`${h.id}: ${total('uses')} of ${total('rounds')}, not ${h.n} of ${h.rounds}`);
    const shown = hideInList(all.map((x) => x.uses));
    matches[h.id] = { n: h.n, rounds: h.rounds, matches: all.map((x, i) => [x.date, x.against, shown[i], x.rounds]) };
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
const lists = JSON.stringify(matches);
if (lists.length > 200_000) throw new Error(`habit-matches.json would be ${lists.length} bytes, over 200 KB`);
writeFileSync(join(import.meta.dirname, '../public/results/habit-matches.json'), lists);
console.log(`Wrote habit-matches.json: ${(lists.length / 1024).toFixed(1)} KB, ${Object.keys(matches).length} habits`);
console.table(rows);
console.log(`${Object.keys(last).length} of today's habits have a last match, ${Object.values(last).filter((l) => l.now).length} with another agent since`);
const sum = (k: string) => rows.reduce((s, r) => s + Number(r[k]), 0);
console.log(`Wrote ${OUT}: ${(text.length
  / 1024).toFixed(1)} KB, ${rows.length} match-ups, ${sum('habits')} habits: ${sum('came back')} came back, ${sum(
  'did not')} did not, ${sum('not tested')} not tested`);
