import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { corsOptions } from './config/cors.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import { createApiRouter } from './routes/index.js';

/**
 * Application factory supporting dependency injection for isolated route tests.
 */
export const createApp = (dependencies = {}) => {
  const app = express();

  // Required for accurate rate-limiting behind Render / reverse proxies
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', apiRateLimiter, createApiRouter(dependencies));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

const app = createApp();

export default app;
