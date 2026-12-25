import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { ensureDatabaseReady } from './src/server/middleware.ts';
import authRoutes from './src/server/routes/authRoutes.ts';
import publicRoutes from './src/server/routes/publicRoutes.ts';
import shopRoutes from './src/server/routes/shopRoutes.ts';
import adminRoutes from './src/server/routes/adminRoutes.ts';
import aiRoutes from './src/server/routes/aiRoutes.ts';
import { startAutomatedBackupScheduler } from './src/server/backupService.ts';
import { db } from './src/db/index.ts';
import { shops } from './src/db/schema.ts';
import { count, eq } from 'drizzle-orm';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false, // Vite dev & Firebase popup inline scripts handled cleanly in iframe preview
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // Required for Firebase Google Sign-In popups
      frameguard: false, // Preview runs inside AI Studio iframe
    })
  );

  const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.APP_URL) configuredOrigins.push(process.env.APP_URL.trim());

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin) return callback(null, { origin: true, credentials: true });

      const requestHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      let sameHost = false;
      try {
        sameHost = Boolean(requestHost && new URL(origin).host === requestHost);
      } catch {
        sameHost = false;
      }

      if (sameHost || configuredOrigins.length === 0 || configuredOrigins.includes(origin)) {
        return callback(null, { origin: true, credentials: true });
      }
      return callback(new Error('Origin not allowed by CORS'));
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Lazy DB migration guard on API routes (never runs at module top level)
  app.use('/api', ensureDatabaseReady);

  // Health check (sanitized; never leaks DB internals)
  app.get('/api/health', async (_req, res) => {
    try {
      const [total] = await db.select({ value: count() }).from(shops);
      const [active] = await db.select({ value: count() }).from(shops).where(eq(shops.status, 'active'));
      res.json({
        status: 'ok',
        service: 'SONAR Multi-Tenant Jewellery Shop OS',
        totalShops: total?.value ?? 0,
        activeShops: active?.value ?? 0,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({ status: 'degraded' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/shops/:shopId', shopRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', aiRoutes);

  return app;
}

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  startAutomatedBackupScheduler();

  app.listen(PORT, () => {
    console.log(`SONAR Jewellery SaaS server running on http://localhost:${PORT}`);
  });
}

// Only bind port when executed directly (allows integration tests to mount createApp cleanly)
const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectExecution) {
  startServer();
}
