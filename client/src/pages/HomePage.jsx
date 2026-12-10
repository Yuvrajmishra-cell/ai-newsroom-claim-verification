import { CheckCircle2, AlertCircle, RefreshCw, Server } from 'lucide-react';
import { useBackendHealth } from '../hooks/useBackendHealth.js';
import { clientEnv } from '../utils/env.js';

export default function HomePage() {
  const { loading, error, data, refresh } = useBackendHealth();

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">AI Newsroom Initialization</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Base full-stack scaffold ready. Gemini and Supabase integrations are deferred to upcoming phases.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-5 w-5 text-slate-600 dark:text-slate-300" />
            <h2 className="text-base font-semibold">Backend Health Check</h2>
          </div>

          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
        </div>

        <p className="mb-3 text-xs font-mono text-slate-500 dark:text-slate-400">
          API Base URL: {clientEnv.apiBaseUrl}
        </p>

        {loading && (
          <p className="text-sm text-slate-600 dark:text-slate-300">Checking backend connectivity...</p>
        )}

        {!loading && error && (
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Backend unreachable</p>
              <p className="text-xs mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {!loading && data && (
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>API Status: {data.status}</span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <dt className="text-slate-500 dark:text-slate-400">Service</dt>
                <dd className="mt-0.5 font-mono font-medium">{data.service}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                <dt className="text-slate-500 dark:text-slate-400">Environment</dt>
                <dd className="mt-0.5 font-mono font-medium">{data.environment}</dd>
              </div>
            </dl>
          </div>
        )}
      </section>
    </div>
  );
}
