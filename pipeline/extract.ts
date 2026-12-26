// Reads every VALORANT match and saves one small file of rounds per series.
// Usage: npm run extract [-- --only 2972936,2748743] [-- --fresh]
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { readSeries } from './read-series.ts';

const OUT = join(DERIVED_DIR, 'rounds');
type Job = { series: string; feed: string; supplement: string };

if (isMainThread) {
  const only = process.argv.includes('--only')
    ? new Set(process.argv[process.argv.indexOf('--only') + 1].split(','))
    : null;
  const fresh = process.argv.includes('--fresh');
  mkdirSync(OUT, { recursive: true });
  const jobs: Job[] = readCsv(join(DATA_DIR, 'val/series.csv'))
    .filter((r) => (!only || only.has(r.series_id)) && (fresh || !existsSync(join(OUT, `${r.series_id}.json`))))
    .map((r) => ({
      series: r.series_id,
      feed: join(DATA_DIR, r.file),
      supplement: r.ability_supplement ? join(DATA_DIR, r.ability_supplement) : ''
    }));
  const total = jobs.length, started = Date.now();
  let done = 0, failed = 0;
  console.log(`${total} matches to read`);
  await Promise.all(Array.from(
    { length: Math.min(Number(process.env.WORKERS ?? 6), total) },
    () => new Promise<void>((finish, fail) => {
      const worker = new Worker(new URL(import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 700 } });
      const next = () => {
        const job = jobs.shift();
        if (job) worker.postMessage(job); else {
          void worker.terminate();
          finish();
        }
      };
      worker.on('message', (m: { series: string; error?: string }) => {
        done++;
        if (m.error) {
          failed++;
          console.error(`${m.series}: ${m.error}`);
        }
        if (done % 50 === 0 || done === total) console.log(`${done}/${total} in ${Math.round((Date.now() - started)
          / 1000)} s`);
        next();
      });
      worker.on('error', fail);
      next();
    })
  ));
  if (failed) {
    console.error(`${failed} matches failed`);
    process.exitCode = 1;
  }
} else {
  parentPort!.on('message', async (job: Job) => {
    try {
      const file = join(OUT, `${job.series}.json`);
      writeFileSync(`${file}.tmp`, JSON.stringify(await readSeries(job.feed, job.supplement, job)));
      renameSync(`${file}.tmp`, file);
      parentPort!.postMessage({ series: job.series });
    } catch (e) { parentPort!.postMessage({ series: job.series, error: String(e) }); }
  });
}
