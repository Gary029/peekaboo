// Serves the built website.
import { readdirSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};
const CSP = 'default-src \'self\'; style-src \'self\' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src \'self\' data: blob:; object-src \'none\'; base-uri \'none\'; frame-ancestors \'none\'';

/** Serves the built website. Every file is read once at the start, so a request can never reach another file. */
export function makeSite(dir: string) {
  const files = new Map<string, { type: string; body: Buffer; small: Buffer }>();
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const type = TYPES[extname(f.name)];
    if (!f.isFile() || !type) continue;
    const full = join(f.parentPath, f.name), body = readFileSync(full);
    files.set(`/${relative(dir, full).split(sep).join('/')}`, { type, body, small: gzipSync(body) });
  }
  if (!files.has('/index.html')) throw new Error(`No website in ${dir}`);
  return (req: IncomingMessage, res: ServerResponse, path: string) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const name = path === '/' ? '/index.html' : path, f = files.get(name);
    if (!f) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
      return;
    }
    const zip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')), body = zip ? f.small : f.body;
    // Files in assets/ have a new name whenever they change. The others are checked again after a few minutes.
    res.setHeader(
      'Cache-Control',
      name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : name === '/index.html'
        ? 'no-cache'
        : 'public, max-age=300'
    );
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (zip) res.setHeader('Content-Encoding', 'gzip');
    res.writeHead(200, { 'Content-Type': f.type, 'Content-Length': body.length }).end(req.method === 'HEAD'
      ? undefined
      : body);
  };
}
