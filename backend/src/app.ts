import cors from 'cors';
import express from 'express';
import { env as defaultEnv, type AppEnv } from './config/env.js';
import { MockDataStoreAdapter, createDb, type GoldenBootsDb } from './db/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createApiRouter } from './routes/index.js';

export interface CreateAppOptions {
  db?: GoldenBootsDb;
  env?: AppEnv;
}

export function createApp(options: CreateAppOptions = {}): express.Express {
  const appEnv = options.env ?? defaultEnv;
  const db = options.db ?? createDb(new MockDataStoreAdapter());
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(
    cors({
      origin: appEnv.APP_BASE_URL,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter(db, appEnv));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
