import { createReadStream, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

/** Shows the rounds behind each count on this computer only. The file is match data, so it is never copied into a build. */
const localEvidence = (mode) => ({
  name: 'local-evidence',
  configureServer(server) {
    const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
    const file = join(resolve(env.PEEKABOO_DERIVED_DIR ?? resolve(env.STL_DATA_DIR
      ?? '../stl-hackathon-2026-grid-starter', '../derived')), 'evidence.json');
    server.middlewares.use('/evidence.json', (_, res) => {
      if (!existsSync(file)) {
        res.setHeader('content-type', 'application/json');
        res.end('null');
        return;
      }
      res.setHeader('content-type', 'application/json');
      createReadStream(file).pipe(res);
    });
  },
});
// Relative paths, so the site also works from a GitHub Pages sub-folder.
export default defineConfig(({ mode, command }) => ({
  base: './',
  // The page asks for the trained model only when it can be there.
  // The same for the chat: a site without the server never asks for it, so no failed request shows in the console.
  define: { 'import.meta.env.VITE_HAS_MODEL': JSON.stringify(command === 'serve' || process.env.MODEL === 'on'), 'import.meta.env.VITE_HAS_CHAT': JSON.stringify(command === 'serve' || process.env.CHAT_UI === 'on') },
  server: { proxy: { '/api/ask': 'http://127.0.0.1:8787' } },
  plugins: [react(), localEvidence(mode)]
}));
