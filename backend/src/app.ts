import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestLogger } from './middleware/request-logger.js';
import { healthRouter } from './routes/health.routes.js';
import { InMemoryRepository } from './repositories/in-memory.repository.js';
import type { ThriveRepository } from './repositories/repository.js';
import { attachIdentity, type AuthEnvironment } from './auth/auth.middleware.js';
import type { JWTVerifyGetKey } from 'jose';
import { apiRouter } from './routes/api.routes.js';
import { PowerAutomatePublisher } from './publication/power-automate.js';
import { resolve } from 'node:path';

export interface AppOptions {
  authEnvironment?: AuthEnvironment;
  keyResolver?: JWTVerifyGetKey;
}

export function createRepository(): ThriveRepository {
  if (env.cosmosEnabled) throw new Error('Cosmos DB is prepared but not implemented. COSMOS_ENABLED must remain false.');
  const configured = env.THRIVE_STORAGE_FILE;
  let storageFile: string;
  if (configured) {
    storageFile = process.cwd().endsWith('backend') && configured.startsWith('backend/')
      ? resolve(process.cwd(), configured.slice('backend/'.length))
      : resolve(process.cwd(), configured);
  } else {
    storageFile = process.cwd().endsWith('backend')
      ? resolve(process.cwd(), '.data/thrive-state.json')
      : resolve(process.cwd(), 'backend/.data/thrive-state.json');
  }
  return new InMemoryRepository(storageFile);
}

export function createApp(repository: ThriveRepository = createRepository(), options: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || env.frontendOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin not allowed by CORS: ${origin}`));
    },
    credentials: true,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(requestLogger);
  app.use(attachIdentity(options.authEnvironment ?? env, options.keyResolver));
  app.use(healthRouter);
  app.use('/api/v1', apiRouter(repository, new PowerAutomatePublisher(env)));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
