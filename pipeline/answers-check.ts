// Do the best past answers to a habit keep working in later matches? Usage: npm run check:answers
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { forMap, mapVersion } from './map-counts.ts';
import { forwardCheck, fullBuy, indexRounds, nameCheckMaps, splitGames, type Observation } from './answers.ts';
import { inputs } from './answers-input.ts';

const { rounds, patch, end } = inputs(), split = splitGames(rounds, end, fullBuy);
const before = new Map<string, Observation[]>(), after = new Map<string, Observation[]>();
// Learn the grid, outline and place assignments only on the earlier games, then freeze them.
for (const m of nameCheckMaps(split.earlier, patch)) {
  const earlier = indexRounds(m).cohorts;
  const later = split.later.filter((r) => r.map === m.map.split('-before-')[0]).map((r) => forMap(
    r,
    patch(r)
  )).filter((r) => r.map === m.map);
  for (const [key, value] of earlier) before.set(key, value);
  for (const [key, value] of indexRounds({ ...m, rounds: later }).cohorts) after.set(key, value);
}
const fullBuyRounds = rounds.filter(fullBuy).length,
  earlierFullBuyRounds = split.earlier.filter(fullBuy).length,
  laterFullBuyRounds = split.later.filter(fullBuy).length;
const fullBuyByMap: Record<string, { total: number; earlier: number; later: number; excluded: number }> = {};
for (const [part, rs] of
  [['total', rounds], ['earlier', split.earlier], ['later', split.later]] as const) for (const r of
  rs) if (fullBuy(r)) {
    const map = mapVersion(r.map, patch(r)),
      counts = fullBuyByMap[map] ??= { total: 0, earlier: 0, later: 0, excluded: 0 };
    counts[part]++;
  }
for (const counts of Object.values(fullBuyByMap)) counts.excluded = counts.total - counts.earlier - counts.later;
const result = {
  ...forwardCheck(before, after),
  cutoff: split.cutoff,
  earlierRounds: split.earlier.length,
  laterRounds: split.later.length,
  excludedRounds: rounds.length - split.earlier.length - split.later.length,
  fullBuyRounds,
  earlierFullBuyRounds,
  laterFullBuyRounds,
  excludedFullBuyRounds: fullBuyRounds - earlierFullBuyRounds - laterFullBuyRounds,
  fullBuyByMap
};
writeFileSync(join(import.meta.dirname, '../public/results/answers-check.json'), JSON.stringify(result));
console.log(JSON.stringify(result, null, 2));
