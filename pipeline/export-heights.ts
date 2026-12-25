// Ground height for the 3D map, from where players stood when they used an ability. One number per square, all teams together.
// Usage: npm run export:heights
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zstdDecompressSync } from 'node:zlib';
import type { MapData } from '../src/data.ts';
import { groundHeights } from './heights.ts';
import { cellOf, mapVersion, turn, type Grid } from './map-counts.ts';
import { DATA_DIR, readCsv } from './paths.ts';

const maps = (JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8')) as MapData).maps as Record<string, MapData['maps'][string] & Grid>;
const games = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val').map((g) => [g.game_id, g])), dir = join(DATA_DIR, 'val-ability-supplements');
const samples: Record<string, Map<number, number[]>> = Object.fromEntries(Object.keys(maps).map((m) => [m, new Map()]));
if (!existsSync(dir)) throw new Error(`Not found: ${dir}`);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.zst'))) for (const line of zstdDecompressSync(readFileSync(join(dir, f))).toString().split('\n')) {
  if (!line) continue;
  const c = JSON.parse(line), info = games.get(c.game_id), s = c.frame_before, name = info?.map_name ?? info?.map;
  // Someone jumping or falling is not standing on the ground.
  if (!info || !name || !s?.position || Math.abs(s.velocity?.z ?? 1) > 1) continue;
  const map = mapVersion(name.toLowerCase(), info.patch), g = maps[map], cell = g && cellOf(turn({ x: s.position.x, y: s.position.y }), g);
  if (cell === null || cell === undefined) continue;
  const list = samples[map].get(cell); if (list) list.push(s.position.z); else samples[map].set(cell, [s.position.z]);
}
const out = Object.fromEntries(Object.entries(maps).map(([m, g]) => [m, groundHeights(g, g.outline, samples[m])]));
writeFileSync(join(import.meta.dirname, '../public/results/heights.json'), JSON.stringify(out));
for (const [m, h] of Object.entries(out)) console.log(m, `${maps[m].outline.filter((c) => (samples[m].get(c)?.length ?? 0) >= 4).length} of ${maps[m].outline.length} squares measured, highest ${Math.max(...h.map((v) => v ?? 0))} m`);
