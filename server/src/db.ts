// The connection to PostgreSQL, and its tables.
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';

/** Local Docker by default. On Google Cloud set DATABASE_URL, or the PG* variables with PGHOST=/cloudsql/<instance>. */
export function makePool(database?: string) {
  const { DATABASE_URL, PGHOST, POSTGRES_PASSWORD } = process.env;
  const limits = { max: Number(process.env.PGPOOL_MAX ?? 5), connectionTimeoutMillis: 5000, statement_timeout: 5000 };
  if (DATABASE_URL) return new pg.Pool({ connectionString: DATABASE_URL, ...limits });
  if (PGHOST) return new pg.Pool(limits);
  return new pg.Pool({
    host: '127.0.0.1',
    port: 5433,
    user: 'peekaboo',
    password: POSTGRES_PASSWORD,
    database: database ?? 'peekaboo', ...limits
  });
}

/** Applies each new file in migrations/ once. The lock stops two servers from doing it together. */
export async function migrate(pool: pg.Pool) {
  const dir = new URL('../migrations/', import.meta.url), c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(7335)');
    await c.query(
      'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await c.query('SELECT name FROM migrations')).rows.map((r) => r.name));
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(f)) continue;
      await c.query(readFileSync(new URL(f, dir), 'utf8'));
      await c.query('INSERT INTO migrations (name) VALUES ($1)', [f]);
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { c.release(); }
}
