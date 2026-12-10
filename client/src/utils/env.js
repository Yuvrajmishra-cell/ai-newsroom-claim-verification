/**
 * Public frontend runtime configuration.
 * Only public VITE_* variables are read here; secret/service_role keys never belong in React.
 */
const normalizeApiBaseUrl = (rawUrl) => {
  const cleaned = String(rawUrl || 'http://localhost:4000/api')
    .trim()
    .replace(/\/+$/, '');
  return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
};

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const clientEnv = {
  apiBaseUrl: normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL),
  appName: import.meta.env.VITE_APP_NAME || 'AI Newsroom',
  supabaseUrl,
  supabaseAnonKey: supabasePublishableKey,
  supabasePublishableKey,
  isSupabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
};
