// Reads where players walked in matches on the supported maps. The files are match data, so they stay outside the repository.
// Usage: npm run extract:routes [-- --only 2934512]
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { MAPS } from './map-counts.ts';
import { readRouteFile } from './read-routes.ts';

const OUT = join(DERIVED_DIR, 'routes'), IN = join(DERIVED_DIR, 'rounds');
if (isMainThread) {
  const only = process.argv.includes('--only')
    ? new Set(process.argv[process.argv.indexOf('--only') + 1].split(','))
    : null;
  mkdirSync(OUT, { recursive: true });
  const files = new Map(readCsv(join(DATA_DIR, 'val/series.csv')).map((r) => [r.series_id, r.file]));
  const jobs = readdirSync(IN).map((f) => f.slice(0, -5)).filter((s) => {
    if ((only && !only.has(s)) || existsSync(join(OUT, `${s}.json`))) return false;
    const text = readFileSync(join(IN, `${s}.json`), 'utf8');
    return MAPS.some((map) => text.includes(`"map":"${map}"`));
  });
  const total = jobs.length, started = Date.now();
  let done = 0;
  console.log(`${total} matches to read`);
  await Promise.all(Array.from(
    { length: Math.min(Number(process.env.WORKERS ?? 4), total) },
    () => new Promise<void>((finish, fail) => {
      const worker = new Worker(new URL(import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 500 } });
      const next = () => {
        const s = jobs.shift();
        if (s) worker.postMessage({ s, path: join(DATA_DIR, files.get(s)!) }); else {
          void worker.terminate();
          finish();
        }
      };
      worker.on('message', (error?: string) => {
        done++;
        if (error) {
          console.error(error);
          process.exitCode = 1;
        }
        if (done % 50 === 0 || done === total) console.log(`${done}/${total} in ${Math.round((Date.now() - started)
          / 1000)} s`);
        next();
      });
      worker.on('error', fail);
      next();
    })
  ));
} else {
  parentPort!.on('message', async ({ s, path }: { s: string; path: string }) => {
    try {
      const file = join(OUT, `${s}.json`);
      writeFileSync(`${file}.tmp`, JSON.stringify(await readRouteFile(path)));
      renameSync(`${file}.tmp`, file);
      parentPort!.postMessage(undefined);
    } catch (e) { parentPort!.postMessage(`${s}: ${e}`); }
  });
}
