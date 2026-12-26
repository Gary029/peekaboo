// Loads the private extracts behind "What other teams did against it".
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { MAPS, mapVersion, publishableMap } from './map-counts.ts';
import { roundId } from './answers.ts';
import type { Round, SeriesResult } from './types.ts';
import type { GearRound } from './read-gear.ts';

/** Load private extracts; stale or missing timing fails closed instead of silently changing the sample. */
export function inputs() {
  const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
    === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
  const dir = join(DERIVED_DIR, 'rounds'), gearDir = join(DERIVED_DIR, 'gear');
  const rounds: Round[] = [], ends = new Map<string, number>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8')) as SeriesResult;
    const selected = data.rounds.filter((r) => {
      const m = info.get(`${r.game}|${r.session}`);
      return m && MAPS.includes(r.map) && publishableMap(mapVersion(r.map, m.patch));
    });
    if (!selected.length) continue;
    const gear = JSON.parse(readFileSync(join(gearDir, file), 'utf8')) as { series: string; rounds: GearRound[] };
    if (gear.series !== data.series) throw new Error(`Wrong gear series in ${file}`);
    const timing = new Map(gear.rounds.map((g) => [`${g.game}|${g.session}|${g.round}`, g]));
    for (const r of selected) {
      const g = timing.get(`${r.game}|${r.session}|${r.round}`),
        started = g && Date.parse(g.startedAt),
        live = g && Date.parse(g.liveAt);
      if (!g || g.timingVersion !== 1 || !Number.isFinite(started) || !Number.isFinite(live) || live! < started!
        || !Number.isFinite(Date.parse(r.date))) throw new Error(`Missing or invalid timing for ${roundId(r)}; run extract:gear -- --refresh`);
      const lower = Math.max(-45, (started! - live!) / 1000 - 0.11);
      const casts = r.casts.filter((c) => Number.isFinite(c.t) && c.t >= lower && (r.end === null || c.t <= r.end
        + 0.11));
      const id = roundId(r);
      if (ends.has(id)) throw new Error(`Duplicate round ${id}`);
      ends.set(id, r.end !== null && Number.isFinite(r.end) && r.end >= 0 ? live! + r.end * 1000 + 100 : Infinity);
      rounds.push({ ...r, casts });
    }
  }
  return {
    rounds,
    patch: (r: Round) => info.get(`${r.game}|${r.session}`)!.patch,
    end: (r: Round) => ends.get(roundId(r))!
  };
}
