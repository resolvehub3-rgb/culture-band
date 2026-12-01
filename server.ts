import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Allow .env values to fill in empty/missing platform-provided variables, and
// resolve .env relative to this file so it is found regardless of cwd.
for (const key of Object.keys(process.env)) {
  if (process.env[key] === '') delete process.env[key];
}
dotenv.config({ path: path.resolve(__dirname, '.env'), override: false });

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(port, 'localhost', () => {
    console.log(`Efadzinam Borborbor Band server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failure:', err);
  process.exit(1);
});
