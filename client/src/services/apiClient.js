import axios from 'axios';
import { clientEnv } from '../utils/env.js';
import { supabase } from './supabaseClient.js';

/**
 * Shared Axios HTTP client configured with environment-driven API base URL.
 * Automatically attaches Supabase Auth access token when a session exists.
 */
const apiClient = axios.create({
  baseURL: clientEnv.apiBaseUrl,
  timeout: 65000, // Allows Render Free Tier cold start + Gemini extraction
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  if (supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
    }
  }
  return config;
});

export default apiClient;
