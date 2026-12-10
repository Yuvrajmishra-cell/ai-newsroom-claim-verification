import { createClient } from '@supabase/supabase-js';
import { clientEnv } from '../utils/env.js';

/**
 * Public browser Supabase client using the anon key only.
 * Returns null if VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not yet configured.
 */
export const supabase = clientEnv.isSupabaseConfigured
  ? createClient(clientEnv.supabaseUrl, clientEnv.supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;
