import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { blockedFiles } from './check-no-data.mjs';

test('blocks data files and copies of the index tables', () => {
  const bad = ['val/events_1_grid.jsonl.zst', 'a.jsonl', 'x/rosters.csv', 'derived/rounds.json', 'cache.duckdb', 'a\\b.parquet', 'public/evidence.json'];
  assert.deepEqual(blockedFiles(bad), bad);
});
test('allows code and published results', () => {
  assert.deepEqual(blockedFiles(['src/App.tsx', 'public/results/lotus.json', 'docs/method.md']), []);
});
test('stops a force-added data file, and finds one hidden in history', () => {
  const dir = mkdtempSync(join(tmpdir(), 'peekaboo-'));
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t.test', '-c', 'core.hooksPath=none', ...a], { cwd: dir });
  const run = (...a) => spawnSync(process.execPath, [resolve('scripts/check-no-data.mjs'), ...a], { cwd: dir }).status;
  try {
    git('init', '-q');
    writeFileSync(join(dir, 'ok.ts'), '1'); git('add', '.'); assert.equal(run(), 0);
    writeFileSync(join(dir, 'fake.jsonl'), '{}'); git('add', '-f', 'fake.jsonl'); assert.equal(run(), 1);
    git('commit', '-qm', 'a'); git('rm', '-q', 'fake.jsonl'); git('commit', '-qm', 'b');
    assert.equal(run(), 0); assert.equal(run('--history'), 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
