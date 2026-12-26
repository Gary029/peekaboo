// The web server: saved plans, and the addresses for MCP, chat and the website.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type pg from 'pg';
import Anthropic from '@anthropic-ai/sdk';
import { NoAnswer, TooMany, type makeAsk } from './ask.ts';
import { BadInput, readPlan } from './plan.ts';

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const hash = (key: string) => createHash('sha256').update(key).digest();
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const SHOWN = 'id, title, opponent, map, notes, cards, version, created_at, updated_at';

async function readJson(req: IncomingMessage) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Send JSON');
  const parts: Buffer[] = [];
  let size = 0;
  for await (const p of req) {
    size += p.length;
    if (size > 32_768) throw new HttpError(413, 'That is too large');
    parts.push(p);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch {
    throw new HttpError(
      400,
      'That is not valid JSON'
    );
  }
}

/** Anyone with a plan's link can read it. Only the browser that made it holds the edit key, so only it can change it. */
type Options = {
  origins?: string[];
  newPlansPerHour?: number;
  site?: (req: IncomingMessage, res: ServerResponse, path: string) => void;
  ready?: () => Promise<void>;
  ask?: ReturnType<typeof makeAsk>;
  mcp?: (req: IncomingMessage, res: ServerResponse, body: unknown) => Promise<void>;
  mcpPerMinute?: number
};
/** Google adds the caller's real address last. Anything before it was sent by the caller and can be made up. */
const caller = (req: IncomingMessage) => String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(
  ',').at(-1)!.trim();

export function makeApp(
  pool: pg.Pool,
  { origins = [], newPlansPerHour = 300, site, ready, ask, mcp, mcpPerMinute = 60 }: Options = {}
) {
  let made = 0, hour = 0, calls = 0, minute = 0;

  async function route(req: IncomingMessage, path: string): Promise<[number, unknown]> {
    if (path === '/api/ask') {
      if (req.method === 'GET') return [200, ask?.status() ?? { on: false, left: 0 }];
      if (req.method !== 'POST' || !ask) throw new HttpError(ask ? 405 : 404, ask ? 'Method not allowed' : 'Not found');
      return [200, await ask.answer(await readJson(req), caller(req))];
    }
    if (path === '/api/live') {
      if (req.method !== 'POST' || !ask) throw new HttpError(
        ask ? 405 : 404,
        ask ? 'Method not allowed' : 'Not found'
      );
      return [200, await ask.live(await readJson(req), caller(req))];
    }
    if (path.startsWith('/api/')) await ready?.();
    if (path === '/api/health') {
      await pool.query('SELECT 1');
      return [200, { ok: true }];
    }
    if (path === '/api/plans' && req.method === 'POST') {
      const p = readPlan(await readJson(req)), now = Math.floor(Date.now() / 3.6e6);
      if (now !== hour) {
        hour = now;
        made = 0;
      }
      if (++made > newPlansPerHour) throw new HttpError(429, 'Too many new plans. Try again later');
      const editKey = randomBytes(24).toString('base64url');
      const { rows } = await pool.query(
        `INSERT INTO plans (edit_key_hash, title, opponent, map, notes, cards) VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${SHOWN}`,
        [hash(editKey), p.title, p.opponent, p.map, p.notes, JSON.stringify(p.cards)]
      );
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
    if (!timingSafeEqual(hash(key), stored.edit_key_hash)) throw new HttpError(
      403,
      'You can read this plan but not change it'
    );
    if (req.method === 'DELETE') {
      await pool.query('DELETE FROM plans WHERE id = $1', [id]);
      return [204, null];
    }
    const body = await readJson(req), p = readPlan(body);
    if (!Number.isInteger(body.version) || body.version < 1 || body.version > 2e9) throw new BadInput(
      'Send the version you edited');
    const { rows } = await pool.query(
      `UPDATE plans SET title=$3, opponent=$4, map=$5, notes=$6, cards=$7, version=version+1, updated_at=now() WHERE id=$1 AND version=$2 RETURNING ${SHOWN}`,
      [id, body.version, p.title, p.opponent, p.map, p.notes, JSON.stringify(p.cards)]
    );
    if (!rows[0]) throw new HttpError(409, 'This plan changed in another tab. Reload it first');
    return [200, rows[0]];
  }

  return createServer(async (req, res) => {
    const origin = req.headers.origin, path = (req.url ?? '/').split('?')[0];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (mcp && path === '/mcp') {
      const fail = (status: number, message: string) => {
        res.writeHead(
          status,
          { 'Content-Type': 'application/json' }
        ).end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
      };
      // AI tools send no Origin. A web page does, and it has no reason to call this.
      if (origin && !origins.includes(origin)) {
        fail(403, 'Not allowed from a web page');
        return;
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST');
        fail(405, 'Method not allowed');
        return;
      }
      const now = Math.floor(Date.now() / 60_000);
      if (now !== minute) {
        minute = now;
        calls = 0;
      }
      if (++calls > mcpPerMinute) {
        fail(429, 'Too many requests. Try again in a minute');
        return;
      }
      try { await mcp(req, res, await readJson(req)); } catch (e) {
        if (!(e instanceof HttpError)) console.error(
          'mcp failed:',
          e instanceof Error ? e.message : e
        );
        if (!res.headersSent) fail(
          e instanceof HttpError ? e.status : 500,
          e instanceof HttpError ? e.message : 'Something went wrong'
        );
      }
      return;
    }
    if (site && !path.startsWith('/api/')) {
      site(req, res, path);
      return;
    }
    res.setHeader('Vary', 'Origin');
    res.setHeader('Cache-Control', 'no-store');
    if (origin && origins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    let status = 500, body: unknown = { error: 'Something went wrong' };
    try { [status, body] = await route(req, path); } catch (e) {
      if (e instanceof HttpError) [status, body] = [e.status, { error: e.message }];
      else if (e instanceof BadInput) [status, body] = [400, { error: e.message }];
      else if (e instanceof TooMany) [status, body] = [429, { error: e.message }];
      else if (e instanceof NoAnswer) [status, body] = [502, { error: e.message }];
      else if (e instanceof Anthropic.APIError) {
        console.error('chat failed:', e.status, e.name);
        [status, body] = [502, { error: 'The chat is not available right now' }];
      } else console.error('request failed:', e instanceof Error ? e.message : e);
    }
    if (status === 413) res.setHeader('Connection', 'close');
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(body === null
      ? undefined
      : JSON.stringify(body));
  });
}
