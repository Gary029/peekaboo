import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type pg from 'pg';
import { BadInput, readPlan } from './plan.ts';

class HttpError extends Error { status: number; constructor(status: number, message: string) { super(message); this.status = status; } }
const hash = (key: string) => createHash('sha256').update(key).digest();
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SHOWN = 'id, title, opponent, map, notes, cards, version, created_at, updated_at';

async function readJson(req: IncomingMessage) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Send JSON');
  const parts: Buffer[] = []; let size = 0;
  for await (const p of req) { size += p.length; if (size > 32_768) throw new HttpError(413, 'Plan is too large'); parts.push(p); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw new HttpError(400, 'That is not valid JSON'); }
}

/** Anyone with a plan's link can read it. Only the browser that made it holds the edit key, so only it can change it. */
export function makeApp(pool: pg.Pool, { origins = [] as string[], newPlansPerHour = 300 } = {}) {
  let made = 0, hour = 0;
  async function route(req: IncomingMessage): Promise<[number, unknown]> {
    const path = new URL(req.url ?? '/', 'http://x').pathname;
    if (path === '/api/health') { await pool.query('SELECT 1'); return [200, { ok: true }]; }
    if (path === '/api/plans' && req.method === 'POST') {
      const p = readPlan(await readJson(req)), now = Math.floor(Date.now() / 3.6e6);
      if (now !== hour) { hour = now; made = 0; }
      if (++made > newPlansPerHour) throw new HttpError(429, 'Too many new plans. Try again later');
      const editKey = randomBytes(24).toString('base64url');
      const { rows } = await pool.query(`INSERT INTO plans (edit_key_hash, title, opponent, map, notes, cards) VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${SHOWN}`,
        [hash(editKey), p.title, p.opponent, p.map, p.notes, JSON.stringify(p.cards)]);
      return [201, { ...rows[0], editKey }];
    }
    const id = path.match(/^\/api\/plans\/([^/]+)$/)?.[1];
    if (!id || !UUID.test(id)) throw new HttpError(404, 'Not found');
    if (req.method === 'GET') {
      const { rows } = await pool.query(`SELECT ${SHOWN} FROM plans WHERE id = $1`, [id]);
      if (!rows[0]) throw new HttpError(404, 'Plan not found');
      return [200, rows[0]];
    }
    if (req.method !== 'PUT' && req.method !== 'DELETE') throw new HttpError(405, 'Method not allowed');
    const stored = (await pool.query('SELECT edit_key_hash FROM plans WHERE id = $1', [id])).rows[0];
    if (!stored) throw new HttpError(404, 'Plan not found');
    const key = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    if (!timingSafeEqual(hash(key), stored.edit_key_hash)) throw new HttpError(403, 'You can read this plan but not change it');
    if (req.method === 'DELETE') { await pool.query('DELETE FROM plans WHERE id = $1', [id]); return [204, null]; }
    const body = await readJson(req), p = readPlan(body);
    if (!Number.isInteger(body.version) || body.version < 1 || body.version > 2e9) throw new BadInput('Send the version you edited');
    const { rows } = await pool.query(`UPDATE plans SET title=$3, opponent=$4, map=$5, notes=$6, cards=$7, version=version+1, updated_at=now() WHERE id=$1 AND version=$2 RETURNING ${SHOWN}`,
      [id, body.version, p.title, p.opponent, p.map, p.notes, JSON.stringify(p.cards)]);
    if (!rows[0]) throw new HttpError(409, 'This plan changed in another tab. Reload it first');
    return [200, rows[0]];
  }
  return createServer(async (req, res) => {
    const origin = req.headers.origin;
    res.setHeader('Vary', 'Origin'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
    if (origin && origins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    }
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    let status = 500, body: unknown = { error: 'Something went wrong' };
    try { [status, body] = await route(req); } catch (e) {
      if (e instanceof HttpError) [status, body] = [e.status, { error: e.message }];
      else if (e instanceof BadInput) [status, body] = [400, { error: e.message }];
      else console.error('request failed:', e instanceof Error ? e.message : e);
    }
    if (status === 413) res.setHeader('Connection', 'close');
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(body === null ? undefined : JSON.stringify(body));
  });
}
