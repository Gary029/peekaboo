// Starts the server.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { makeApp } from './app.ts';
import { makeAsk } from './ask.ts';
import { makePool, migrate } from './db.ts';
import { makeMcp } from './mcp.ts';
import { openRounds } from './rounds.ts';
import { makeSite } from './site.ts';

const pool = makePool();
pool.on('error', (e) => console.error('database connection lost:', e.message));
// The website must open even when the database is off, so the tables are prepared on the first plan request and retried if that fails.
let tables: Promise<void> | undefined;
const ready = () => (tables ??= migrate(pool).catch((e) => {
  tables = undefined;
  throw e;
}));
const origins = (process.env.ALLOWED_ORIGINS ?? (process.env.K_SERVICE
  ? ''
  : 'http://localhost:5173')).split(',').map((s) => s.trim()).filter(Boolean);
const site = process.env.SITE_DIR ? makeSite(process.env.SITE_DIR) : undefined;
// The published counts: from the built website, or from public/ on a developer's computer.
const results = join(process.env.SITE_DIR ?? join(import.meta.dirname, '../../public'), 'results'),
  rounds = existsSync(results) ? openRounds(results) : undefined;
// Each question costs money, so the chat needs its own switch as well as a key.
const count = (v: string | undefined, usual: number) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n >= 0 ? n : usual;
};
const client = process.env.CHAT === 'on' ? new Anthropic() : undefined;
const ask = rounds && makeAsk(
  rounds,
  { client, model: process.env.CHAT_MODEL || undefined, perDay: count(process.env.CHAT_PER_DAY, 100) }
);
const port = Number(process.env.PORT ?? 8787);
// Google Cloud Run sets K_SERVICE and needs the server open to its own network. Locally it stays on this PC.
const server = makeApp(pool, { origins, site, ready, ask, mcp: rounds && makeMcp(rounds) }).listen(
  port,
  process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1',
  () => console.log(`Peekaboo server on port ${port}`)
);
process.on('SIGTERM', () => server.close(() => pool.end()));
