import { Link } from 'react-router-dom';
import {
  Newspaper,
  Clock,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  FilePlus2,
  Activity,
} from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import StatCard from '../components/StatCard.jsx';
import ArticleStatusBadge from '../components/ArticleStatusBadge.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { LoadingState, ErrorState } from '../components/StateFeedback.jsx';
import { formatDateTime } from '../utils/editorialHelpers.js';

export default function DashboardPage() {
  const {
    articles,
    recentActivity,
    metrics,
    loadingArticles,
    apiError,
    refreshLiveArticles,
  } = useNewsroom();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Editorial Verification Overview
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track incoming drafts, extracted claims, flagged discrepancies, and human publication sign-offs.
          </p>
        </div>

        <Link
          to="/submit"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Submit Article</span>
        </Link>
      </div>

      <MockDataNotice />

      {loadingArticles && <LoadingState message="Loading newsroom verification queue..." />}
      {!loadingArticles && apiError && (
        <ErrorState
          title="Unable to reach database API"
          message={apiError}
          onRetry={refreshLiveArticles}
        />
      )}

      {/* 5 Core KPI Cards */}
      <section aria-label="Verification metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Total Articles"
          value={metrics.totalArticles}
          subtext="In editorial queue"
          icon={Newspaper}
          accentClass="text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-950/60"
        />
        <StatCard
          label="Pending Articles"
          value={metrics.pendingArticles}
          subtext="Draft, in review, or revision"
          icon={Clock}
          accentClass="text-slate-700 bg-slate-100 dark:text-slate-300 dark:bg-slate-800"
        />
        <StatCard
          label="Total Extracted Claims"
          value={metrics.totalClaims}
          subtext="Facts, opinions & quotes"
          icon={Layers}
          accentClass="text-indigo-600 bg-indigo-50 dark:text-indigo-400 dark:bg-indigo-950/60"
        />
        <StatCard
          label="Verified Claims"
          value={metrics.verifiedClaims}
          subtext="Backed by Tier 1–3 sources"
          icon={CheckCircle2}
          accentClass="text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/60"
        />
        <StatCard
          label="Unsupported Claims"
          value={metrics.unsupportedClaims}
          subtext={`${metrics.contradictedClaims} contradicted also flagged`}
          icon={AlertTriangle}
          accentClass="text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-950/60"
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Article Verification Status */}
        <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Article Verification Status</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Per-article claim completion and flagged anomalies
              </p>
            </div>
            <Link
              to="/articles"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              <span>View all</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="space-y-3">
            {articles.map((article) => {
              const total = article.claims.length;
              const verified = article.claims.filter(
                (c) => c.verification_status === 'Verified' || c.verification_status === 'Not Applicable'
              ).length;
              const flagged = article.claims.filter((c) =>
                ['Unsupported', 'Contradicted'].includes(c.verification_status)
              ).length;
              const pct = total > 0 ? Math.round((verified / total) * 100) : 0;

              return (
                <div
                  key={article.id}
                  className="rounded-lg border border-slate-200 p-4 transition hover:border-blue-200 dark:border-slate-800 dark:hover:border-slate-700"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <Link
                        to={`/articles/${article.id}`}
                        className="font-semibold text-sm text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400"
                      >
                        {article.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {article.byline_author} · {article.section_beat} · Target {article.target_publish_date}
                      </p>
                    </div>
                    <ArticleStatusBadge status={article.article_status} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                      <span className="font-mono-data">
                        {verified}/{total} resolved
                      </span>
                      {flagged > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {flagged} flagged
                        </span>
                      )}
                      {article.date_inconsistencies.length > 0 && (
                        <span className="font-medium text-rose-700 dark:text-rose-300">
                          {article.date_inconsistencies.length} date alert(s)
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/articles/${article.id}/verify`}
                        className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Verify Claims
                      </Link>
                      <span className="text-slate-300 dark:text-slate-700">|</span>
                      <Link
                        to={`/articles/${article.id}/report`}
                        className="font-medium text-slate-600 hover:underline dark:text-slate-300"
                      >
                        Report
                      </Link>
                    </div>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        flagged > 0 ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Recent Activity */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold">Recent Activity</h2>
          </div>

          <ol className="space-y-4">
            {recentActivity.slice(0, 6).map((item) => (
              <li
                key={item.id}
                className="relative border-l-2 border-slate-200 pl-4 dark:border-slate-700"
              >
                <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-blue-600 dark:bg-blue-400" />
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {item.action}
                </p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                  {item.detail}
                </p>
                <p className="mt-1 font-mono-data text-[11px] text-slate-400 dark:text-slate-500">
                  {item.actor} · {formatDateTime(item.timestamp)}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
