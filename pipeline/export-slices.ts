// Usage: node --env-file-if-exists=.env pipeline/export-slices.ts
// Reads the existing map grids and writes counts only; map.json and evidence are never modified.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { makeSlices, type SliceMap } from './slices.ts';
import type { Round, SeriesResult } from './types.ts';

const root = join(import.meta.dirname, '../public/results'), out = join(root, 'slices');
const map = JSON.parse(readFileSync(join(root, 'map.json'), 'utf8')) as {
  maps: Record<string, SliceMap>;
  teams: Record<string, string>
};
const games = readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid === 'True');
const valid = new Set(games.map((g) => `${g.game_id}|${g.session}`)),
  patches = Object.fromEntries(games.map((g) => [g.game_id, g.patch]));
const dir = join(DERIVED_DIR, 'rounds');
const rounds: Round[] = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => valid.has(`${r.game}|${r.session}`)));
const files = makeSlices(rounds, patches, map.maps, new Set(Object.keys(map.teams)));
const output = files.map((file) => ({ name: `${file.team}-${file.map}.json`, text: JSON.stringify(file) }));
for (const file of output) if (Buffer.byteLength(file.text) > 1_000_000) throw new Error(`${file.name} exceeds 1 MB`);
mkdirSync(out, { recursive: true });
for (const file of output) writeFileSync(join(out, file.name), file.text);
console.log(`Wrote ${output.length} slice files; largest ${Math.max(
  0,
  ...output.map((f) => Buffer.byteLength(f.text))
)} bytes.`);
