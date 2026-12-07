import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './backend/config/db.ts';
import { env } from './backend/config/env.ts';
import adminRoutes from './backend/routes/adminRoutes.ts';
import authRoutes from './backend/routes/authRoutes.ts';
import bookingRoutes from './backend/routes/bookingRoutes.ts';
import notificationRoutes from './backend/routes/notificationRoutes.ts';
import providerRoutes from './backend/routes/providerRoutes.ts';
import walletRoutes from './backend/routes/walletRoutes.ts';

initDatabase();

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = new Set<string>([
    `http://localhost:${env.PORT}`,
    `http://127.0.0.1:${env.PORT}`,
  ]);
  if (env.APP_URL) {
    try {
      allowedOrigins.add(new URL(env.APP_URL).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'Sahulat Services Platform' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/providers', providerRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/notifications', notificationRoutes);

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ message: err.message });
      return;
    }
    if (err && err.message && err.message.includes('verification documents')) {
      res.status(400).json({ message: err.message });
      return;
    }
    next(err);
  });

  const server = http.createServer(app);

  if (env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: process.env.DISABLE_HMR === 'true' ? false : { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  let listenPort = env.PORT;
  const maxPort = Math.min(env.PORT + 10, 65535);

  server.once('listening', () => {
    console.log(`Sahulat Services server listening on http://localhost:${listenPort}`);
  });

  const startListening = () => {
    server.listen(listenPort, '0.0.0.0');
  };

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && listenPort < maxPort) {
      listenPort += 1;
      console.warn(`Port ${listenPort - 1} is busy, trying ${listenPort}...`);
      setTimeout(startListening, 100);
      return;
    }
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Ports ${env.PORT}-${maxPort} are all in use. Stop an old "npm run dev" process and try again.`
      );
      process.exit(1);
    }
    console.error('Server failed to start:', err);
    process.exit(1);
  });

  startListening();
}

startServer();
