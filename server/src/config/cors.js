import { env } from './env.js';

/**
 * Strict CORS configuration for local development and configured client origins.
 */
export const corsOptions = {
  origin: (origin, callback) => {
    const allowedOrigins = env.clientOrigin
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    // Allow non-browser health probes (no Origin header) and explicitly allowed origins
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    const corsError = new Error(`Origin ${origin} is not allowed by CORS policy`);
    corsError.statusCode = 403;
    return callback(corsError);
  },
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  maxAge: 600,
};
