// Runs every step that rebuilds the results, in order, and stops at the first error. Usage: npm run add:data
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const steps = [
  'extract',
  'extract:routes',
  'extract:gear',
  'export:map',
  'export:bots',
  'export:slices',
  'export:heights',
  'export:usual',
  'export:ways',
  'export:styles',
  'export:players',
  'export:watch',
  'export:spending',
  'export:surprises',
  'export:spike',
  'export:pistol',
  'export:live',
  'train:site',
  'export:answers',
  'export:look-back',
  'verify',
  'evaluate',
  'check:habits',
  'check:bots',
  'check:usual',
  'check:styles',
  'check:watch',
  'check:spike',
  'check:pistol',
  'check:live',
  'check:site',
  'check:team',
  'check:rush',
  'check:open',
  'check:set-up',
  'check:gear',
  'check:answers',
  'check:data',
];

type Snapshot = Map<string, string>;
type Options = {
  dryRun?: boolean;
  runStep: (step: string) => number | null;
  snapshot: () => Snapshot;
  log: (line: string) => void;
  error?: (line: string) => void;
};

export function compareResults(before: Snapshot, after: Snapshot): string[] {
  return [...new Set([...before.keys(), ...after.keys()])].sort().flatMap((name) => {
    const change = !before.has(name) ? 'added' : !after.has(name) ? 'deleted' : before.get(name) !== after.get(name)
      ? 'modified'
      : '';
    return change ? [`  ${change}: public/results/${name}`] : [];
  });
}

export function runAddData({ dryRun, runStep, snapshot, log, error = log }: Options): number {
  if (dryRun) {
    for (const step of steps) log(`npm run ${step}`);
    return 0;
  }
  let before: Snapshot;
  try { before = snapshot(); } catch {
    error('Could not inspect public/results. Stopped.');
    return 1;
  }
  let failed = false;
  for (const step of steps) {
    log(`Running npm run ${step}`);
    let status: number | null = null;
    try { status = runStep(step); } catch { /* Report the step, not potentially private child output. */ }
    if (status !== 0) {
      error(`Failed: npm run ${step} (${status === null ? 'could not start' : `exit code ${status}`}). Stopped.`);
      failed = true;
      break;
    }
  }
  try {
    const changes = compareResults(before, snapshot());
    log(changes.length ? 'Changed files:' : 'No files changed in public/results.');
    for (const change of changes) log(change);
  } catch {
    error('Could not inspect public/results after running steps.');
    return 1;
  }
  return failed ? 1 : 0;
}

function resultSnapshot(root: string): Snapshot {
  const result: Snapshot = new Map();

  function visit(dir: string, prefix = '') {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const name = prefix ? `${prefix}/${entry.name}` : entry.name, path = join(dir, entry.name);
      if (entry.isDirectory()) visit(path, name);
      else if (entry.isFile()) result.set(name, createHash('sha256').update(readFileSync(path)).digest('hex'));
    }
  }

  if (existsSync(root)) visit(root);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== '--dry-run')) {
    console.error('Usage: npm run add:data [-- --dry-run]');
    process.exitCode = 1;
  } else {
    const root = fileURLToPath(new URL('..', import.meta.url));
    process.exitCode = runAddData({
      dryRun: args.includes('--dry-run'),
      runStep: (step) => {
        if (!process.env.npm_execpath) throw new Error('npm is required');
        return spawnSync(
          process.execPath,
          [process.env.npm_execpath, 'run', step],
          { cwd: root, stdio: 'ignore' }
        ).status;
      },
      snapshot: () => resultSnapshot(join(root, 'public/results')), log: console.log, error: console.error
    });
  }
}
