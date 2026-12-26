// Writes public/results/answers.json: what other teams did against a habit. Usage: npm run export:answers
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findHabits } from '../src/cards.ts';
import type { MapData } from '../src/data.ts';
import { forMap, type Grid } from './map-counts.ts';
import { answerCounts, choosePool, cohortKey, indexRounds, personalKey, type Side } from './answers.ts';
import { inputs } from './answers-input.ts';

const out = join(import.meta.dirname, '../public/results'),
  data = JSON.parse(readFileSync(join(out, 'map.json'), 'utf8')) as MapData;
const { rounds, patch } = inputs();
const habits = Object.keys(data.maps).flatMap((map) => Object.keys(data.teams).flatMap((team) => findHabits(
  data,
  team,
  map
)));
const result = [];
for (const [map, hs] of Map.groupBy(habits, (h) => h.map)) {
  const shape = data.maps[map] as typeof data.maps[string] & Grid;
  const wanted = new Set(hs.map((h) => cohortKey(map, h.side as Side, h.ability, h.place)));
  const mapped = rounds.filter((r) => r.map === map.split('-before-')[0]).map((r) => forMap(
    r,
    patch(r)
  )).filter((r) => r.map === map);
  const index = indexRounds({ grid: shape, near: shape.near, rounds: mapped }, wanted);
  for (const h of hs) {
    const side = h.side as Side,
      own = index.personal.get(personalKey(h.team, map, side, h.player, h.agent, h.ability, h.place)) ?? [];
    const pool = choosePool(own, index.cohorts.get(cohortKey(map, side, h.ability, h.place)) ?? [], h.team);
    result.push({
      id: h.id, team: h.team, map, side, player: h.player, agent: h.agent, ability: h.ability, place: h.place,
      pooled: pool.pooled, ownRounds: own.length, sampleSize: pool.rounds.length, answers: answerCounts(pool.rounds)
    });
  }
}
const text = JSON.stringify({ minOwnRounds: 15, minComparisonRounds: 10, habits: result });
writeFileSync(join(out, 'answers.json'), text);
console.log(`answers.json: ${result.length} habits, ${result.filter((h) => h.answers.length).length} with answers, ${text.length} bytes`);
