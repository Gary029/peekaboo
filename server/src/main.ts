import { makeApp } from './app.ts';
import { makePool, migrate } from './db.ts';

const pool = makePool();
pool.on('error', (e) => console.error('database connection lost:', e.message));
await migrate(pool);
const origins = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
const port = Number(process.env.PORT ?? 8787);
// Google Cloud Run sets K_SERVICE and needs the server open to its own network. Locally it stays on this PC.
const server = makeApp(pool, { origins }).listen(port, process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1', () => console.log(`Peekaboo server on port ${port}`));
process.on('SIGTERM', () => server.close(() => pool.end()));
