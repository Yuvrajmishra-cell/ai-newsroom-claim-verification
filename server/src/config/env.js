import dotenv from 'dotenv';

dotenv.config();

const parseNumber = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const supabaseSecretKey = (
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  ''
).trim();

const supabasePublishableKey = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  ''
).trim();

/**
 * Centralized server environment configuration.
 * Credentials are read server-side only and never exposed in API payloads.
 */
export const env = {
  port: parseNumber(process.env.PORT, 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  rateLimitWindowMs: parseNumber(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  rateLimitMaxRequests: parseNumber(process.env.RATE_LIMIT_MAX_REQUESTS, 100),
  analyzeRateLimitMax: parseNumber(process.env.ANALYZE_RATE_LIMIT_MAX, 10),
  supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
  supabasePublishableKey,
  supabaseSecretKey,
  supabaseServiceRoleKey: supabaseSecretKey,
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiCacheTtlMs: parseNumber(process.env.GEMINI_CACHE_TTL_MS, 10 * 60 * 1000),
};
