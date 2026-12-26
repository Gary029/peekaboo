// Writes Boo's aggregate comparisons and short lists of unusual rounds; never writes gear extracts.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { forMap, type Grid } from './map-counts.ts';
import {
  analyseMap,
  BANDS,
  currentMap,
  RARE,
  roundKey,
  suppressSmallOperatorSet,
  type GearRound,
  type GearSeries,
  type SurprisesData
} from './surprises.ts';
import type { MapData } from '../src/data.ts';
import type { Round, SeriesResult } from './types.ts';

const out = join(import.meta.dirname, '../public/results'),
  data: MapData = JSON.parse(readFileSync(join(out, 'map.json'), 'utf8'));
const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
  === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
const dir = join(DERIVED_DIR, 'rounds'), gearDir = join(DERIVED_DIR, 'gear');
const key = (r: Round) => `${r.game}|${r.session}`;
const rounds = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds)
  .filter((r) => info.has(key(r)) && currentMap(r.map, info.get(key(r))!.patch));
const gear = new Map<string, GearRound>();
for (const series of new Set(rounds.map((r) => r.series))) {
  const file = join(gearDir, `${series}.json`);
  if (!existsSync(file)) throw new Error(`Missing gear extract ${file}; run extract:gear before exporting surprises.`);
  const input = JSON.parse(readFileSync(file, 'utf8')) as GearSeries;
  if (input.series !== series) throw new Error(`Wrong series in ${file}`);
  for (const r of input.rounds) gear.set(roundKey(r), r);
}
const result: SurprisesData = { rare: RARE, bands: BANDS, lists: {}, operator: {}, operatorCases: 0 };
for (const [map, rs] of Map.groupBy(rounds, (r) => r.map)) {
  const m = data.maps[map] as typeof data.maps[string] & Grid;
  const named = { map, grid: m, near: m.near, rounds: rs.map((r) => forMap(r, info.get(key(r))!.patch)) };
  const found = analyseMap(named, gear, data.lineup, (r) => {
    const g = info.get(key(r))!;
    return { patch: g.patch, number: Number(g.game_number) };
  });
  Object.assign(result.lists, found.lists);
  Object.assign(result.operator, found.operator);
}
suppressSmallOperatorSet(result);
const text = JSON.stringify(result);
writeFileSync(join(out, 'surprises.json'), text);
console.log(`surprises.json: ${(text.length / 1024).toFixed(0)} KB; ${result.operatorCases} Operator cases`);
