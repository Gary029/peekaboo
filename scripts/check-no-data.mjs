// Stops GRID match data from being committed or pushed.
// Usage: check-no-data.mjs            staged files
//        check-no-data.mjs --history  every file in every commit
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const BLOCKED = [
  /\.(zst|jsonl|parquet|sqlite|sqlite3|duckdb|db)$/i,
  /(^|\/)stl-hackathon-2026-grid-starter(\/|$)/i,
  /(^|\/)derived\//i,
  /(^|\/)public\/model\//i, // trained on the match data
  /(^|\/)evidence[^/]*\.json$/i,
  /(^|\/)events_\d+_grid/i,
  /(^|\/)(series|rosters|games|players|teams|tournaments|characters)\.csv$/i,
];
export const blockedFiles = (files) => files.filter((f) => BLOCKED.some((r) => r.test(f.replaceAll('\\', '/'))));

const git = (...args) => execFileSync('git', ['-c', 'core.quotepath=off', ...args], { encoding: 'utf8', maxBuffer: 1e8 });

export const listFiles = (history) =>
  (history ? git('log', '--all', '--pretty=format:', '--name-only', '--diff-filter=AMR') : git('diff', '--cached', '--name-only', '--diff-filter=AMR'))
    .split('\n').filter(Boolean);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bad = [...new Set(blockedFiles(listFiles(process.argv.includes('--history'))))];
  if (bad.length) {
    console.error('Stopped: these look like GRID match data, which the licence forbids sharing:\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log('OK: no match data found.');
}
