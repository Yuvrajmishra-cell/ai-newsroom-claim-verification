import { env } from '../config/env.js';

/**
 * Computes runtime readiness flags without exposing secret values.
 */
export const getSystemHealth = () => {
  return {
    status: 'ok',
    service: 'ai-newsroom-api',
    environment: env.nodeEnv,
    gemini_configured: Boolean(env.geminiApiKey),
    supabase_configured: Boolean(env.supabaseUrl && env.supabaseSecretKey),
    supabase_url_configured: Boolean(env.supabaseUrl),
    supabase_publishable_configured: Boolean(env.supabasePublishableKey),
    uptime_seconds: Math.round(process.uptime()),
  };
};
