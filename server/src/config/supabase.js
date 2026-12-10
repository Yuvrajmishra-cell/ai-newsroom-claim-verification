import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

let cachedAdminClient = null;
let cachedPublicClient = null;

/**
 * Returns a server-only Supabase admin client using SUPABASE_SECRET_KEY
 * (or legacy SUPABASE_SERVICE_ROLE_KEY). NEVER expose this client or key to React.
 */
export const getSupabaseAdminClient = () => {
  if (!env.supabaseUrl || !env.supabaseSecretKey) {
    return null;
  }

  if (!cachedAdminClient) {
    cachedAdminClient = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return cachedAdminClient;
};

/**
 * Returns a non-privileged server Supabase client using SUPABASE_PUBLISHABLE_KEY
 * (for diagnostics/readiness checks only; never used for privileged DB mutations).
 */
export const getSupabasePublicClient = () => {
  if (!env.supabaseUrl || !env.supabasePublishableKey) {
    return null;
  }

  if (!cachedPublicClient) {
    cachedPublicClient = createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return cachedPublicClient;
};
