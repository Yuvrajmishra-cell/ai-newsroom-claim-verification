import { Link } from 'react-router-dom';
import { User, Palette, Server, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useBackendHealth } from '../hooks/useBackendHealth.js';
import { VERIFICATION_STATUSES } from '../data/mockNewsroomData.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { clientEnv } from '../utils/env.js';

export default function SettingsPage() {
  const { previewUser, isLiveMode, authConfigured, signOutPreview } = useNewsroom();
  const { theme, toggleTheme } = useTheme();
  const { loading, error, data, refresh } = useBackendHealth();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile & Settings</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage preview profile context, theme preferences, and inspect live backend API connectivity.
        </p>
      </div>

      {/* Preview Profile Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-lg font-bold text-white">
              {(previewUser.name || 'G').charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold">
                  {previewUser.isAuthenticated ? previewUser.name : 'Not Signed In'}
                </h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    isLiveMode
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {isLiveMode
                    ? 'Supabase Authenticated'
                    : authConfigured
                      ? 'Signed Out'
                      : 'Credentials Pending'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {previewUser.email} · Role: <code className="font-mono-data">{previewUser.role}</code>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isLiveMode ? (
              <button
                type="button"
                onClick={signOutPreview}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <span>Sign Out</span>
              </button>
            ) : (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <User className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Appearance & Accessible Statuses */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold">Appearance & Theme</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Current mode: <span className="font-semibold capitalize">{theme}</span> (saved locally)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
          </button>
        </div>

        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Accessible Verification Status Palette (Icon + Color + Text)
          </p>
          <div className="flex flex-wrap gap-2">
            {VERIFICATION_STATUSES.map((status) => (
              <StatusBadge key={status} status={status} />
            ))}
          </div>
        </div>
      </section>

      {/* Backend & Service Integration Status */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <div>
              <h2 className="text-base font-semibold">Backend & Service Integrations</h2>
              <p className="font-mono-data text-xs text-slate-500 dark:text-slate-400">
                API Endpoint: {clientEnv.apiBaseUrl}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Check Health</span>
          </button>
        </div>

        {loading && (
          <p className="text-xs text-slate-500 dark:text-slate-400">Checking Express API...</p>
        )}

        {!loading && error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Express Backend Offline</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {!loading && data && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" /> Express Health API
              </p>
              <p className="mt-1 font-mono-data text-emerald-700 dark:text-emerald-200">
                {data.status} ({data.environment})
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <p className="font-semibold text-slate-700 dark:text-slate-200">Google Gemini API</p>
              <p className="mt-1 font-mono-data text-slate-500 dark:text-slate-400">
                {data.gemini_configured ? 'Configured' : 'Pending Integration Phase'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/60">
              <p className="font-semibold text-slate-700 dark:text-slate-200">Supabase Auth & DB</p>
              <p className="mt-1 font-mono-data text-slate-500 dark:text-slate-400">
                {data.supabase_configured ? 'Configured' : 'Pending Integration Phase'}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
