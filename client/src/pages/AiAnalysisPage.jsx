import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Sparkles, Search, Quote, Calendar, Link2, CheckSquare, Loader2 } from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { CLAIM_CATEGORIES, VERIFICATION_STATUSES } from '../data/mockNewsroomData.js';
import ClaimCategoryBadge from '../components/ClaimCategoryBadge.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { EmptyState, ErrorState } from '../components/StateFeedback.jsx';

export default function AiAnalysisPage() {
  const { articleId } = useParams();
  const { articles, isLiveMode, runPreviewExtraction } = useNewsroom();

  const [selectedArticleId, setSelectedArticleId] = useState(
    articleId || articles[0]?.id || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');

  const activeArticle =
    articles.find((a) => a.id === (articleId || selectedArticleId)) || articles[0];

  const handleExtract = async () => {
    if (!activeArticle) return;
    setExtracting(true);
    setExtractError('');
    try {
      await runPreviewExtraction(activeArticle.id);
    } catch (err) {
      setExtractError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to extract claims from article.'
      );
    } finally {
      setExtracting(false);
    }
  };

  const filteredClaims = useMemo(() => {
    if (!activeArticle) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeArticle.claims.filter((claim) => {
      const matchesSearch =
        !q ||
        claim.claim_text.toLowerCase().includes(q) ||
        (claim.exact_quote || '').toLowerCase().includes(q) ||
        (claim.quote_speaker || '').toLowerCase().includes(q);
      const matchesCategory =
        categoryFilter === 'all' || claim.claim_type === categoryFilter;
      const matchesStatus =
        statusFilter === 'all' || claim.verification_status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [activeArticle, searchQuery, categoryFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">AI Claim Analysis</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Inspect decomposed claims, categories, extracted dates, verification statuses, and attached evidence counts.
          </p>
        </div>

        {activeArticle && (
          <div className="flex items-center gap-2">
            {activeArticle.claims.length === 0 && (
              <button
                type="button"
                disabled={extracting}
                onClick={handleExtract}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {extracting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {extracting
                    ? 'Extracting Claims...'
                    : isLiveMode
                      ? 'Extract Claims with Gemini'
                      : 'Run Preview Split'}
                </span>
              </button>
            )}
            <Link
              to={`/articles/${activeArticle.id}/verify`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <CheckSquare className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Open Verification Workbench</span>
            </Link>
          </div>
        )}
      </div>

      <MockDataNotice
        title="Preview Extraction — AI Output Is Not Evidence"
        description="This unconfigured preview uses sample claims. With Supabase connected, analysis runs through the backend Gemini service. AI extraction is preliminary and never marks claims as Verified."
      />

      {extractError && (
        <ErrorState
          title="Claim Extraction Error"
          message={extractError}
          onRetry={handleExtract}
        />
      )}

      {/* Article Selector + Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:grid-cols-12">
        {!articleId && (
          <div className="md:col-span-4">
            <label htmlFor="analysis-article" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Active Article
            </label>
            <select
              id="analysis-article"
              value={activeArticle?.id || ''}
              onChange={(e) => setSelectedArticleId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={articleId ? 'md:col-span-6' : 'md:col-span-4'}>
          <label htmlFor="claim-search" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Search Claims
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="claim-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search claim text, quotes, speakers..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className={articleId ? 'md:col-span-3' : 'md:col-span-2'}>
          <label htmlFor="category-filter" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Category
          </label>
          <select
            id="category-filter"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">All Categories</option>
            {CLAIM_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>

        <div className={articleId ? 'md:col-span-3' : 'md:col-span-2'}>
          <label htmlFor="status-filter" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
            Status
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">All Statuses</option>
            {VERIFICATION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Claims Table */}
      {!activeArticle || activeArticle.claims.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No claims extracted for this article yet"
          description="Click 'Run Preview Split' to generate sample Pending claims from the draft text."
          action={
            activeArticle && (
              <button
                type="button"
                disabled={extracting}
                onClick={handleExtract}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {extracting
                  ? 'Extracting Claims...'
                  : isLiveMode
                    ? 'Extract Claims with Gemini'
                    : 'Run Preview Split'}
              </button>
            )
          }
        />
      ) : filteredClaims.length === 0 ? (
        <EmptyState
          title="No matching claims"
          description="Adjust your search term, category, or verification status filter."
          action={
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('all');
                setStatusFilter('all');
              }}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Clear Claim Filters
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">#</th>
                  <th className="px-4 py-3 font-semibold">Claim Text</th>
                  <th className="px-4 py-3 font-semibold">Claim Category</th>
                  <th className="px-4 py-3 font-semibold">Extracted Date</th>
                  <th className="px-4 py-3 font-semibold">Verification Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Evidence Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredClaims.map((claim) => (
                  <tr
                    key={claim.id}
                    className="align-top transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3.5 font-mono-data text-xs text-slate-500">
                      #{claim.sequence_number}
                    </td>
                    <td className="px-4 py-3.5 max-w-md space-y-1.5">
                      <p className="text-sm text-slate-900 dark:text-slate-100 leading-snug">
                        {claim.claim_text}
                      </p>
                      {claim.exact_quote && (
                        <p className="inline-flex items-start gap-1.5 rounded bg-teal-50 px-2 py-1 text-xs text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                          <Quote className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>
                            Verbatim: “{claim.exact_quote}” — {claim.quote_speaker}
                          </span>
                        </p>
                      )}
                      {claim.numbers?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {claim.numbers.map((num, idx) => (
                            <span
                              key={idx}
                              className="font-mono-data rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {num.raw_text}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <ClaimCategoryBadge category={claim.claim_type} />
                    </td>
                    <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                      {claim.dates && claim.dates.length > 0 ? (
                        <div className="space-y-1">
                          {claim.dates.map((d, idx) => (
                            <div
                              key={idx}
                              className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-mono-data text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <Calendar className="h-3 w-3 text-slate-400" />
                              <span>{d.raw_text}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StatusBadge status={claim.verification_status} />
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <Link
                        to={`/articles/${activeArticle.id}/evidence`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 font-mono-data text-xs font-medium text-slate-700 hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:text-slate-200 dark:hover:text-blue-400"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>{claim.sources?.length || 0}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
