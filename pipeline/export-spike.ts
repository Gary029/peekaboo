// Stream the original feeds to validate plant multiplicity; round references stay in the private derived directory.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { MapData } from '../src/data.ts';
import { lineups, MAPS, mapVersion } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { readLines } from './read-series.ts';
import { countSpike, packAbilities, roundKey } from './spike.ts';
import type { SpikeMap, SpikeRound } from './spike-types.ts';
import type { GearRound } from './read-gear.ts';
import type { Round, SeriesResult } from './types.ts';

const out = join(import.meta.dirname, '../public/results');

// Match read-series.ts restart/rollback semantics, counting even plants with no usable position.
async function plantCounts(series: string, feed: string): Promise<Map<string, number>> {
  const found = new Map<string, { game: string; session: number; count: number }>();
  let session = 0, live: string | null = null;
  const wanted = /"type":"(?:grid-started-feed|series-!started-game|game-!?started-round|player-completed-plantBomb)"/;
  for await (const line of readLines(feed)) {
    if (!wanted.test(line)) continue;
    const envelope = JSON.parse(line) as { events: { type: string; actor: { id: string }; target: { id: string } }[] };
    for (const e of envelope.events) {
      if (e.type === 'grid-started-feed') {
        session++;
        live = null;
        continue;
      }
      const current = Math.max(1, session);
      if (e.type === 'series-!started-game') {
        for (const [k, v] of found) if (v.game === e.target.id && v.session === current) {
          found.delete(k);
          if (live === k) live = null;
        }
      } else if (e.type === 'game-started-round' || e.type === 'game-!started-round') {
        const number = Number(String(e.target.id).split('-').at(-1)), k = roundKey(series, e.actor.id, current, number);
        found.delete(k);
        if (e.type === 'game-started-round') {
          found.set(k, { game: e.actor.id, session: current, count: 0 });
          live = k;
        } else live = null;
      } else if (e.type === 'player-completed-plantBomb' && live) found.get(live)!.count++;
    }
  }
  return new Map([...found].map(([k, v]) => [k, v.count]));
}

// The private cache contains round keys, never public results. A changed feed is always rescanned.
async function cachedPlantCounts(series: string, feed: string) {
  const dir = join(DERIVED_DIR, 'spike-plants');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${encodeURIComponent(series)}.json`), stat = statSync(feed);
  if (existsSync(path)) {
    try {
      const cache = JSON.parse(readFileSync(path, 'utf8')) as {
        version: number;
        size: number;
        mtime: number;
        counts: [string, number][]
      };
      if (cache.version === 1 && cache.size === stat.size && cache.mtime === stat.mtimeMs
        && Array.isArray(cache.counts)) return new Map(cache.counts);
    } catch { /* An interrupted cache write is repaired by rescanning the feed. */ }
  }
  const counts = await plantCounts(series, feed);
  writeFileSync(path, JSON.stringify({ version: 1, size: stat.size, mtime: stat.mtimeMs, counts: [...counts] }));
  return counts;
}

export async function loadSpike() {
  const data = JSON.parse(readFileSync(join(out, 'map.json'), 'utf8')) as MapData;
  const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
    === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
  const feeds = new Map(readCsv(join(DATA_DIR, 'val/series.csv')).map((s) => [s.series_id, join(DATA_DIR, s.file)]));
  const dir = join(DERIVED_DIR, 'rounds'), gearDir = join(DERIVED_DIR, 'gear');
  const rows: SpikeRound[] = [],
    fives = new Map<string, Set<string>>(),
    ends = new Map<string, number>(),
    jobs: { series: string; rounds: SpikeRound[]; feed: string | undefined }[] = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const data = JSON.parse(readFileSync(join(dir, file), 'utf8')) as SeriesResult;
    const rounds = data.rounds.filter((r) => {
      const g = info.get(`${r.game}|${r.session}`);
      return !!g && MAPS.includes(r.map) && mapVersion(r.map, g.patch) === r.map;
    });
    if (!rounds.length) continue;
    for (const [k, v] of lineups(rounds)) fives.set(k, new Set(v.keys()));
    const path = join(gearDir, file),
      gear = existsSync(path)
        ? JSON.parse(readFileSync(path, 'utf8')) as { series: string; rounds: GearRound[] }
        : null;
    if (gear && gear.series !== data.series) throw new Error(`Wrong gear series in ${file}`);
    const timing = new Map((gear?.rounds ?? []).map((r) => [roundKey(data.series, r.game, r.session, r.round), r]));
    const selected = rounds.map((r): SpikeRound => {
      const id = roundKey(r.series, r.game, r.session, r.round),
        g = timing.get(id),
        live = g ? Date.parse(g.liveAt) : NaN;
      ends.set(
        id,
        Number.isFinite(live) && r.end !== null && Number.isFinite(r.end) && r.end >= 0
          ? live + r.end * 1000 + 100
          : Infinity
      );
      return { round: r, plants: null, roster: g?.timingVersion === 1 ? g.roster : null };
    });
    rows.push(...selected);
    jobs.push({ series: data.series, rounds: selected, feed: feeds.get(data.series) });
  }
  let done = 0, missingFeeds = 0;
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => {
    for (; ;) {
      const job = jobs.pop();
      if (!job) return;
      if (!job.feed || !existsSync(job.feed)) missingFeeds++;
      else {
        const counts = await cachedPlantCounts(job.series, job.feed);
        for (const row of job.rounds) {
          const r: Round = row.round;
          row.plants = counts.get(roundKey(r.series, r.game, r.session, r.round)) ?? null;
        }
      }
      done++;
      if (done % 25 === 0) console.log(`Validated ${done} feeds`);
    }
  }));
  return {
    input: { rounds: rows, maps: data.maps as unknown as Record<string, SpikeMap>, lineups: data.lineup, fives },
    ends,
    missingFeeds
  };
}

async function main() {
  const { input, missingFeeds } = await loadSpike(), result = countSpike(input);
  const text = JSON.stringify(packAbilities(result)), bytes = Buffer.byteLength(text);
  console.log('Invalid/unknown values:', result.invalid, `missing feeds: ${missingFeeds}`);
  if (bytes >= 250 * 1024) throw new Error(`spike.json would be ${bytes} bytes, over the 250 KB limit`);
  writeFileSync(join(out, 'spike.json'), text);
  console.log(`spike.json: ${bytes} bytes; ${result.abilities.length} ability rows; ${result.abilities.filter((a) => a.habit).length} habits`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
