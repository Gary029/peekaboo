// Writes aggregate team gear totals to public/results/spending.json. Run after export:map and extract.
// node --env-file-if-exists=.env pipeline/export-spending.ts
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MapData } from '../src/data.ts';
import { MAPS } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { countSpending, currentRounds } from './spending.ts';
import type { SeriesResult } from './types.ts';

const out = join(import.meta.dirname, '../public/results');
const map: MapData = JSON.parse(readFileSync(join(out, 'map.json'), 'utf8'));
const dir = join(DERIVED_DIR, 'rounds');
const rounds = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(join(dir, f), 'utf8')) as SeriesResult).rounds);
const valid = currentRounds(rounds, readCsv(join(DATA_DIR, 'meta/games.csv')).map((g) => ({
  game_id: g.game_id, session: g.session, title: g.title, session_valid: g.session_valid, patch: g.patch,
})));
const text = JSON.stringify(countSpending(valid, Object.keys(map.teams), MAPS));
writeFileSync(join(out, 'spending.json'), text);
console.log(`spending.json: ${(text.length / 1024).toFixed(0)} KB`);