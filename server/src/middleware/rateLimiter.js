import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

/**
 * Global rate limiter protecting API routes.
 */
export const apiRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.rateLimitMaxRequests,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests from this client. Please try again shortly.',
    },
  },
});

/**
 * Stricter rate limiter protecting free-tier AI extraction quotas.
 */
export const analyzeRateLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.analyzeRateLimitMax,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'ANALYZE_RATE_LIMIT_EXCEEDED',
      message: 'Too many AI extraction requests. Please wait before re-analyzing.',
    },
  },
});
