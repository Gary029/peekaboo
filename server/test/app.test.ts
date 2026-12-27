import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { makeApp } from '../src/app.ts';
import { makePool, migrate } from '../src/db.ts';
import { makeSite } from '../src/site.ts';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';

// Uses its own database, so saved plans are never touched.
const admin = makePool(), pool = makePool('peekaboo_test');
pool.on('error', () => {});
const server = makeApp(pool, { origins: ['https://demo.test'], newPlansPerHour: 8 });
let base = '';
before(async () => {
  assert.ok(!process.env.DATABASE_URL && !process.env.PGHOST, 'tests only run on the local database');
  await admin.query('DROP DATABASE IF EXISTS peekaboo_test WITH (FORCE)');
  await admin.query('CREATE DATABASE peekaboo_test');
  await Promise.all([migrate(pool), migrate(pool)]); // two servers starting together
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async () => {
  server.close();
  await pool.end();
  await admin.query('DROP DATABASE IF EXISTS peekaboo_test WITH (FORCE)');
  await admin.end();
});

const call = async (method: string, path: string, body?: unknown, key?: string) => {
  const r = await fetch(
    base + path,
    {
      method,
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }), ...(key
          && { authorization: `Bearer ${key}` })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    }
  );
  const t = await r.text();
  return { status: r.status, body: t ? JSON.parse(t) : null };
};
const plan = {
  title: 'Lotus\'); DROP TABLE plans;--',
  opponent: 'Example',
  map: 'lotus',
  notes: 'Kunci pintu 🐹',
  cards: [{ kind: 'stop', title: 'Trap', detail: '', habit: '7|haven|defend|1|cypher|trapwire|12' }]
};

test('saves a plan, reads it back, and never shows the key again', async () => {
  const made = await call('POST', '/plans', plan);
  assert.equal(made.status, 201);
  assert.ok(made.body.editKey.length >= 32);
  const read = await call('GET', `/plans/${made.body.id}`);
  for (const k of ['title', 'opponent', 'map', 'notes', 'cards'] as const) assert.deepEqual(read.body[k], plan[k]);
  assert.ok(!JSON.stringify(read.body).includes('key'));
});
test('only the edit key can change or delete a plan', async () => {
  const { body: p } = await call('POST', '/plans', plan), url = `/plans/${p.id}`;
  assert.equal((await call('PUT', url, { ...plan, version: 1 })).status, 403);
  assert.equal((await call('DELETE', url, undefined, 'wrong')).status, 403);
  assert.equal((await call('PUT', url, { ...plan, title: 'New', version: 1 }, p.editKey)).body.title, 'New');
  assert.equal((await call('PUT', url, { ...plan, title: 'Old tab', version: 1 }, p.editKey)).status, 409);
  assert.equal((await call('DELETE', url, undefined, p.editKey)).status, 204);
  assert.equal((await call('GET', url)).status, 404);
});
test('a full plan with every exact spot is saved', async () => {
  const cards = Array.from({ length: 22 }, (_, i) => ({ kind: 'spot', title: `Spot ${i}`, detail: '', habit: `spot|0|${i}|1023|dark-cover` }));
  assert.equal((await call('POST', '/plans', { title: 'x', cards })).status, 201);
});
test('refuses bad input with a clear message', async () => {
  for (const bad of [
    {},
    [],
    { title: ' ' },
    { title: 'x'.repeat(121) },
    { title: 'a\0b' },
    { title: 'x', cards: [1] },
    { title: 'x', cards: Array(23).fill(plan.cards[0]) }
  ])
    assert.equal((await call('POST', '/plans', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await call('POST', '/plans', { title: 'x', notes: 'x'.repeat(40_000) })).status, 413);
  assert.equal((await call('GET', '/plans/not-an-id')).status, 404);
});
test('only our own site may call it from a browser', async () => {
  const from = async (origin: string) => (await fetch(`${base}/health`, { headers: { origin } })).headers.get(
    'access-control-allow-origin');
  assert.equal(await from('https://demo.test'), 'https://demo.test');
  assert.equal(await from('https://evil.test'), null);
});
test('stops a flood of new plans', async () => {
  let last = 0;
  for (let i = 0; i < 9; i++) last = (await call('POST', '/plans', plan)).status;
  assert.equal(last, 429);
});
test('serves only the built website, and still does when the database is off', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'peekaboo-'));
  mkdirSync(join(dir, 'dist/assets'), { recursive: true });
  writeFileSync(join(dir, 'secret.json'), 'secret');
  writeFileSync(join(dir, 'dist/index.html'), '<h1>Peekaboo</h1>');
  writeFileSync(join(dir, 'dist/assets/a.js'), '1');
  let tries = 0;
  const s = makeApp(pool, {
    site: makeSite(join(dir, 'dist')), ready: async () => {
      tries++;
      throw new Error('database off');
    }
  });
  await new Promise<void>((r) => { s.listen(0, '127.0.0.1', r); });
  const port = (s.address() as AddressInfo).port, get = (p: string) => fetch(`http://127.0.0.1:${port}${p}`);
  try {
    const home = await get('/?plan=x');
    assert.equal(home.status, 200);
    assert.equal(await home.text(), '<h1>Peekaboo</h1>');
    assert.match(home.headers.get('content-security-policy')!, /default-src 'self'/);
    assert.match((await get('/assets/a.js')).headers.get('cache-control')!, /immutable/);
    // Sent as typed: fetch would tidy these paths first.
    for (const p of [
      '/../secret.json',
      '/%2e%2e/secret.json',
      '/..\\secret.json',
      '/evidence.json',
      '//x'
    ]) assert.equal(await new Promise((r) => request({ port, host: '127.0.0.1', path: p }, (x) => {
      x.resume();
      r(x.statusCode);
    }).end()), 404, p);
    assert.equal((await get('/api/health')).status, 500);
    await get('/api/health');
    assert.equal(tries, 2, 'tries again');
  } finally {
    s.close();
    rmSync(dir, { recursive: true });
  }
});
