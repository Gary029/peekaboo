import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compareResults, runAddData, steps } from './add-data.ts';

const scripts = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  scripts: Record<string, string>
}).scripts;

test('runs every extract, export and check in dependency order', () => {
  const calls: string[] = [], output: string[] = [];
  assert.equal(runAddData({
    runStep: (step) => {
      calls.push(step);
      return 0;
    }, snapshot: () => new Map(), log: (line) => output.push(line)
  }), 0);
  assert.deepEqual(calls, steps);
  assert.equal(new Set(calls).size, calls.length);
  for (const prefix of ['extract', 'export:', 'check:']) {
    const expected = Object.keys(scripts).filter((s) => prefix === 'extract'
      ? s === prefix || s.startsWith('extract:')
      : s.startsWith(prefix));
    assert.deepEqual(calls.filter((s) => expected.includes(s)).sort(), expected.sort());
  }
  const index = (name: string) => calls.indexOf(name);
  assert.ok(index('extract') < index('extract:routes') && index('extract') < index('extract:gear'));
  const exports = calls.filter((s) => s.startsWith('export:'));
  const checks = calls.filter((s) => s.startsWith('check:'));
  for (const name of exports) {
    assert.ok(index('extract:routes') < index(name) && index('extract:gear') < index(name));
    if (name !== 'export:map') assert.ok(index('export:map') < index(name));
    for (const check of checks) assert.ok(index(name) < index(check));
  }
  assert.equal(calls.at(-1), 'check:data');
  assert.ok(output.some((line) => line.includes('No files changed')));
});

test('dry run lists steps without invoking the runner or reading results', () => {
  const output: string[] = [];
  assert.equal(runAddData({
    dryRun: true,
    runStep: () => { throw Error('runner called'); },
    snapshot: () => { throw Error('snapshot called'); },
    log: (line) => output.push(line)
  }), 0);
  assert.deepEqual(output, steps.map((step) => `npm run ${step}`));
});

test('stops at the first failed step and reports changed results', () => {
  const calls: string[] = [], output: string[] = [], errors: string[] = [];
  let snapshots = 0;
  const status = runAddData({
    runStep: (step) => {
      calls.push(step);
      return step === 'export:map' ? 7 : 0;
    },
    snapshot: () => ++snapshots === 1 ? new Map([['old.json', 'a']]) : new Map([['old.json', 'b'], ['new.json', 'c']]),
    log: (line) => output.push(line), error: (line) => errors.push(line)
  });
  assert.equal(status, 1);
  assert.deepEqual(calls, steps.slice(0, steps.indexOf('export:map') + 1));
  assert.deepEqual(errors, ['Failed: npm run export:map (exit code 7). Stopped.']);
  assert.ok(output.includes('  modified: public/results/old.json'));
  assert.ok(output.includes('  added: public/results/new.json'));
});

test('runner exceptions stop without exposing private error details', () => {
  const calls: string[] = [], errors: string[] = [];
  assert.equal(runAddData({
    runStep: (step) => {
      calls.push(step);
      throw Error('private round');
    }, snapshot: () => new Map(), log: () => {}, error: (line) => errors.push(line)
  }), 1);
  assert.deepEqual(calls, ['extract']);
  assert.deepEqual(errors, ['Failed: npm run extract (could not start). Stopped.']);
});

test('every failing step, including checks, prevents all later steps', () => {
  for (const [index, failedStep] of steps.entries()) {
    const calls: string[] = [], errors: string[] = [];
    const status = runAddData({
      runStep: (step) => {
        calls.push(step);
        return step === failedStep ? null : 0;
      },
      snapshot: () => new Map(), log: () => {}, error: (line) => errors.push(line)
    });
    assert.equal(status, 1);
    assert.deepEqual(calls, steps.slice(0, index + 1));
    assert.deepEqual(errors, [`Failed: npm run ${failedStep} (could not start). Stopped.`]);
  }
});

test('a failed initial snapshot stops before running any steps', () => {
  const errors: string[] = [];
  assert.equal(runAddData({
    runStep: () => { throw Error('runner called'); }, snapshot: () => { throw Error('private data'); },
    log: () => {}, error: (line) => errors.push(line)
  }), 1);
  assert.deepEqual(errors, ['Could not inspect public/results. Stopped.']);
});

test('result comparison detects added, deleted and content-changed files only', () => {
  assert.deepEqual(compareResults(
    new Map([['same', 'a'], ['removed', 'b'], ['changed', 'c']]),
    new Map([['same', 'a'], ['added', 'd'], ['changed', 'e']])
  ), [
    '  added: public/results/added', '  modified: public/results/changed', '  deleted: public/results/removed',
  ]);
});
