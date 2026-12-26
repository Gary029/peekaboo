// Reads gun inventories in matches on supported maps. The files stay outside the repository.
// Usage: node --env-file-if-exists=.env pipeline/gear.ts [--only 2934512] [--refresh]
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { MAPS } from './map-counts.ts';
import { GEAR_SCHEMA, readGearFile } from './read-gear.ts';

const OUT = join(DERIVED_DIR, 'gear'), IN = join(DERIVED_DIR, 'rounds');
if (isMainThread) {
  const fromRepo = relative(fileURLToPath(new URL('..', import.meta.url)), OUT);
  if (!fromRepo || (!isAbsolute(fromRepo) && fromRepo !== '..' && !fromRepo.startsWith(`..${sep}`))) throw new Error(
    'Gear extracts must be outside the repository');
  const workers = Number(process.env.WORKERS ?? 4);
  if (!Number.isInteger(workers) || workers < 1) throw new Error('WORKERS must be a positive integer');
  const only = process.argv.includes('--only')
    ? new Set(process.argv[process.argv.indexOf('--only') + 1].split(','))
    : null;
  const refresh = process.argv.includes('--refresh');
  mkdirSync(OUT, { recursive: true });
  const files = new Map(readCsv(join(DATA_DIR, 'val/series.csv')).map((r) => [r.series_id, r]));
  const jobs = readdirSync(IN).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((s) => {
    if ((only && !only.has(s)) || (!refresh && existsSync(join(OUT, `${s}.json`)))) return false;
    const text = readFileSync(join(IN, `${s}.json`), 'utf8');
    return MAPS.some((map) => text.includes(`"map":"${map}"`));
  });
  const total = jobs.length, started = Date.now();
  let done = 0;
  console.log(`${total} matches to read`);
  await Promise.all(Array.from({ length: Math.min(workers, total) }, () => new Promise<void>((finish, fail) => {
    const worker = new Worker(new URL(import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 500 } });
    const next = () => {
      const s = jobs.shift();
      if (s) {
        const row = files.get(s);
        worker.postMessage({
          s,
          path: row?.file ? join(DATA_DIR, row.file) : '',
          supplement: row?.ability_supplement ? join(DATA_DIR, row.ability_supplement) : ''
        });
      } else {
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
  })));
} else {
  parentPort!.on('message', async ({ s, path, supplement }: { s: string; path: string; supplement: string }) => {
    const file = join(OUT, `${s}.json`), temp = `${file}.${randomUUID()}.tmp`;
    try {
      if (!path) throw new Error('series not found in val/series.csv');
      if (existsSync(file)) {
        const previous = JSON.parse(readFileSync(file, 'utf8'));
        if (previous.series !== s || !Array.isArray(previous.rounds) || previous.rounds.some((r: any) =>
          !r || typeof r.game !== 'string' || typeof r.session !== 'number' || typeof r.round !== 'number' || !r.teams
          || !r.players)) {
          throw new Error('refusing to overwrite an unrecognized gear extract');
        }
      }
      writeFileSync(
        temp,
        JSON.stringify({ schemaVersion: GEAR_SCHEMA, series: s, rounds: await readGearFile(path, supplement) }),
        { flag: 'wx' }
      );
      renameSync(temp, file);
      parentPort!.postMessage(undefined);
    } catch (e) {
      rmSync(temp, { force: true });
      parentPort!.postMessage(`${s}: ${e}`);
    }
  });
}
