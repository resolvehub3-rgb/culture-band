import express from 'express';
import path from 'node:path';
import { publicRouter } from './routes/public';
import { paymentsRouter } from './routes/payments';
import { aiRouter } from './routes/ai';
import { adminRouter } from './routes/admin';

export function createApp() {
  const app = express();

  // Capture raw body bytes specifically for Moolre webhook signature verification
  app.use(
    express.json({
      limit: '15mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.use('/api/public', publicRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/admin', adminRouter);

  // Serve the built SPA in traditional (non-Vercel) production deployments.
  if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
