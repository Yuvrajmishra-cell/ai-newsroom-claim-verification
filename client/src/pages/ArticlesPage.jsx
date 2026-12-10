import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Filter, FilePlus2, RotateCcw, Eye, Sparkles, CheckSquare } from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { ARTICLE_STATUSES } from '../data/mockNewsroomData.js';
import ArticleStatusBadge from '../components/ArticleStatusBadge.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { EmptyState, LoadingState, ErrorState } from '../components/StateFeedback.jsx';
import { countWords, formatDateOnly } from '../utils/editorialHelpers.js';

export default function ArticlesPage() {
  const { articles, loadingArticles, apiError, refreshLiveArticles } = useNewsroom();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [flagFilter, setFlagFilter] = useState('all');

  useEffect(() => {
    const paramQ = searchParams.get('q') || '';
    setSearchQuery(paramQ);
  }, [searchParams]);

  const filteredArticles = useMemo(() => {
    return articles.filter((article) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        article.title.toLowerCase().includes(q) ||
        (article.byline_author || '').toLowerCase().includes(q) ||
        (article.section_beat || '').toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'all' || article.article_status === statusFilter;

      const hasUnsupportedOrContradicted = (article.claims || []).some((c) =>
        ['Unsupported', 'Contradicted'].includes(c.verification_status)
      );
      const hasDateFlags = (article.date_inconsistencies || []).length > 0;

      const matchesFlag =
        flagFilter === 'all' ||
        (flagFilter === 'flagged_claims' && hasUnsupportedOrContradicted) ||
        (flagFilter === 'date_alerts' && hasDateFlags);

      return matchesSearch && matchesStatus && matchesFlag;
    });
  }, [articles, searchQuery, statusFilter, flagFilter]);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setFlagFilter('all');
    setSearchParams({});
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Articles Queue</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Search, filter, and inspect submitted news drafts across the verification pipeline.
          </p>
        </div>

        <Link
          to="/submit"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>New Submission</span>
        </Link>
      </div>

      <MockDataNotice />

      {loadingArticles && <LoadingState message="Fetching articles from PostgreSQL..." />}
      {!loadingArticles && apiError && (
        <ErrorState
          title="Unable to load articles"
          message={apiError}
          onRetry={refreshLiveArticles}
        />
      )}

      {/* Search & Filter Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:grid-cols-12">
        <div className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, author, or beat..."
            aria-label="Filter articles by search text"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
          />
        </div>

        <div className="md:col-span-3">
          <div className="relative">
            <Filter className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by article status"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="all">All Statuses</option>
              {ARTICLE_STATUSES.map((st) => (
                <option key={st.value} value={st.value}>
                  {st.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="md:col-span-3">
          <select
            value={flagFilter}
            onChange={(e) => setFlagFilter(e.target.value)}
            aria-label="Filter by editorial flags"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">All Risk Flags</option>
            <option value="flagged_claims">Has Unsupported / Contradicted</option>
            <option value="date_alerts">Has Date Inconsistencies</option>
          </select>
        </div>

        <div className="md:col-span-1 flex justify-end">
          <button
            type="button"
            onClick={clearFilters}
            title="Reset filters"
            className="inline-flex w-full items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Articles Table / Empty State */}
      {filteredArticles.length === 0 ? (
        <EmptyState
          title="No matching articles"
          description="No drafts matched your active search query or status filters."
          action={
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Reset All Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Article & Byline</th>
                  <th className="px-4 py-3 font-semibold">Method / Words</th>
                  <th className="px-4 py-3 font-semibold">Claims</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Target Publish</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredArticles.map((article) => {
                  const totalClaims = article.claims.length;
                  const verifiedClaims = article.claims.filter(
                    (c) => c.verification_status === 'Verified'
                  ).length;
                  const flaggedClaims = article.claims.filter((c) =>
                    ['Unsupported', 'Contradicted'].includes(c.verification_status)
                  ).length;

                  return (
                    <tr
                      key={article.id}
                      className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3.5 max-w-xs">
                        <Link
                          to={`/articles/${article.id}`}
                          className="font-semibold text-slate-900 hover:text-blue-600 dark:text-slate-100 dark:hover:text-blue-400 line-clamp-2"
                        >
                          {article.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {article.byline_author} · {article.section_beat}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <span className="font-mono-data">
                          {article.submission_method === 'txt_upload' ? '.txt file' : 'Pasted'}
                        </span>
                        <span className="block text-slate-400">
                          {countWords(article.raw_text)} words
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                        <span className="font-mono-data font-semibold">
                          {verifiedClaims}/{totalClaims}
                        </span>{' '}
                        <span className="text-slate-500 dark:text-slate-400">verified</span>
                        {flaggedClaims > 0 && (
                          <span className="block text-amber-700 dark:text-amber-300 font-medium">
                            {flaggedClaims} flagged
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <ArticleStatusBadge status={article.article_status} />
                      </td>
                      <td className="px-4 py-3.5 font-mono-data text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDateOnly(article.target_publish_date)}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/articles/${article.id}`}
                            title="Article Details"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Details</span>
                          </Link>
                          <Link
                            to={`/articles/${article.id}/analysis`}
                            title="AI Claim Analysis"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                            <span>Claims</span>
                          </Link>
                          <Link
                            to={`/articles/${article.id}/verify`}
                            title="Verify Claims"
                            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700"
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            <span>Verify</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
