import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  FileDown,
  Printer,
  Download,
  ShieldAlert,
  ExternalLink,
  AlertTriangle,
  Database,
  BookOpenCheck,
} from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { fetchArticleReportApi } from '../services/newsroomApi.js';
import { INITIAL_MOCK_ARTICLES } from '../data/mockNewsroomData.js';
import ArticleStatusBadge from '../components/ArticleStatusBadge.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import ClaimCategoryBadge from '../components/ClaimCategoryBadge.jsx';
import QualityTierBadge from '../components/QualityTierBadge.jsx';
import { LoadingState, ErrorState, EmptyState } from '../components/StateFeedback.jsx';
import { formatDateOnly, formatDateTime } from '../utils/editorialHelpers.js';
import { downloadVerificationPdf } from '../utils/pdfReportGenerator.js';

const CLAIM_TYPE_LABELS = {
  verifiable_fact: 'Verifiable Fact',
  opinion: 'Opinion',
  quotation: 'Quotation',
};

/**
 * Builds an explicitly labeled fictional academic sample dossier from the
 * Case Study No. 168 illustrative draft (never presented as real verified news).
 */
const buildFictionalSampleDossier = () => {
  const sample = INITIAL_MOCK_ARTICLES[0];
  return {
    isFictionalSample: true,
    report_metadata: {
      platform: 'AI Newsroom – Intelligent News Content Verification Platform',
      generated_at: new Date().toISOString(),
      epistemic_disclaimer:
        'ILLUSTRATIVE FICTIONAL SAMPLE (CASE STUDY NO. 168) — Fictional sample content only; never treat as real verified news. AI analysis is preliminary and human editor verification is required.',
    },
    article: {
      id: sample.id,
      title: `[FICTIONAL SAMPLE] ${sample.title}`,
      byline_author: sample.byline_author,
      section_beat: sample.section_beat,
      submission_method: sample.submission_method,
      submitted_at: sample.created_at,
      analyzed_at: '2026-12-05T09:20:00Z',
      ai_model_used: 'gemini-3.5-flash-lite (illustrative output)',
      target_publish_date: sample.target_publish_date,
      article_status: sample.article_status,
    },
    summary_metrics: {
      total_claims: sample.claims.length,
      by_status: {
        Verified: sample.claims.filter((c) => c.verification_status === 'Verified').length,
        Unsupported: sample.claims.filter((c) => c.verification_status === 'Unsupported').length,
        Contradicted: sample.claims.filter((c) => c.verification_status === 'Contradicted').length,
        'Needs Further Review': sample.claims.filter(
          (c) => c.verification_status === 'Needs Further Review'
        ).length,
        'Not Applicable': sample.claims.filter(
          (c) => c.verification_status === 'Not Applicable'
        ).length,
        Pending: sample.claims.filter((c) => c.verification_status === 'Pending').length,
      },
      total_sources_attached: sample.claims.reduce((n, c) => n + c.sources.length, 0),
      claims_missing_evidence: sample.claims.filter(
        (c) => c.sources.length === 0 && c.claim_type !== 'opinion'
      ).length,
    },
    claims: sample.claims.map((c) => ({
      ...c,
      missing_evidence: c.sources.length === 0 && c.claim_type !== 'opinion',
    })),
    date_inconsistencies: sample.date_inconsistencies,
    editorial_decision: {
      status: sample.article_status,
      decided_by_name: sample.decided_by_name,
      decided_by_role: 'editor',
      decided_at: sample.decided_at,
      decision_notes: sample.decision_notes,
    },
  };
};

export default function ReportsPage() {
  const { articleId } = useParams();
  const { isLiveMode, articles } = useNewsroom();

  const [selectedArticleId, setSelectedArticleId] = useState(
    articleId || articles[0]?.id || ''
  );
  const [liveDossier, setLiveDossier] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState('');
  const [showFictionalSample, setShowFictionalSample] = useState(false);

  useEffect(() => {
    if (articleId) {
      setSelectedArticleId(articleId);
    } else if (!selectedArticleId && articles[0]?.id) {
      setSelectedArticleId(articles[0].id);
    }
  }, [articleId, articles, selectedArticleId]);

  const loadLiveReport = async (targetId) => {
    if (!isLiveMode || !targetId) return;
    setLoadingReport(true);
    setReportError('');
    try {
      const dossier = await fetchArticleReportApi(targetId);
      setLiveDossier(dossier);
    } catch (err) {
      setReportError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to generate verification report from database.'
      );
      setLiveDossier(null);
    } finally {
      setLoadingReport(false);
    }
  };

  useEffect(() => {
    if (isLiveMode && selectedArticleId) {
      loadLiveReport(selectedArticleId);
    } else {
      setLiveDossier(null);
    }
  }, [isLiveMode, selectedArticleId]);

  const activeDossier = isLiveMode
    ? liveDossier
    : showFictionalSample
      ? buildFictionalSampleDossier()
      : null;

  const handleDownloadPdf = () => {
    if (!activeDossier) return;
    downloadVerificationPdf(activeDossier, {
      isSampleFictional: Boolean(activeDossier.isFictionalSample),
    });
  };

  const handleDownloadJson = () => {
    if (!activeDossier) return;
    const blob = new Blob([JSON.stringify(activeDossier, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeDossier.article.id}-verification-dossier.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const statusCounts = activeDossier?.summary_metrics?.by_status || {};

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Claim-Checking Reports</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Downloadable multi-page PDF editorial verification reports built from PostgreSQL records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLiveMode && !articleId && articles.length > 0 && (
            <select
              value={selectedArticleId}
              onChange={(e) => setSelectedArticleId(e.target.value)}
              aria-label="Select database article for report"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          )}

          {activeDossier && (
            <>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export JSON</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-700"
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>Download PDF Report</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Database Required Gate when Supabase is not connected */}
      {!isLiveMode && (
        <div className="no-print rounded-xl border border-amber-200 bg-amber-50 p-5 text-xs text-amber-950 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200 space-y-3">
          <div className="flex items-start gap-3">
            <Database className="h-5 w-5 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <div>
              <p className="text-sm font-semibold">
                Real Database Records Required for Production Reports
              </p>
              <p className="mt-1 opacity-90">
                Production PDF reports are generated exclusively from live Supabase PostgreSQL records via{' '}
                <code className="font-mono-data">GET /api/articles/:id/report</code> (no mock data is used for live reports).
                Configure <code className="font-mono-data">docs/DATABASE_SETUP.md</code> and sign in to export reports for submitted articles.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowFictionalSample((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              <span>
                {showFictionalSample
                  ? 'Hide Illustrative Fictional Sample'
                  : 'Inspect Case Study No. 168 Fictional Sample Output'}
              </span>
            </button>
          </div>
        </div>
      )}

      {isLiveMode && loadingReport && (
        <LoadingState message="Loading verification dossier from PostgreSQL..." />
      )}

      {isLiveMode && !loadingReport && reportError && (
        <ErrorState
          title="Unable to build database report"
          message={reportError}
          onRetry={() => loadLiveReport(selectedArticleId)}
        />
      )}

      {isLiveMode && !loadingReport && !reportError && articles.length === 0 && (
        <EmptyState
          title="No submitted articles in database"
          description="Submit an article, extract claims, and verify sources to generate a PDF report."
        />
      )}

      {/* Rendered Editorial Dossier Preview */}
      {activeDossier && (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8 space-y-6">
          {activeDossier.isFictionalSample && (
            <div className="rounded-lg border border-purple-200 bg-purple-50 px-4 py-2.5 text-xs font-semibold text-purple-900 dark:border-purple-900/70 dark:bg-purple-950/40 dark:text-purple-200">
              ILLUSTRATIVE FICTIONAL SAMPLE (CASE STUDY NO. 168) — Clearly labeled fictional demonstration content; never real verified news.
            </div>
          )}

          {/* Header */}
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-start sm:justify-between dark:border-slate-800">
            <div>
              <p className="font-mono-data text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
                AI Newsroom · Editorial Verification Dossier
              </p>
              <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                {activeDossier.article.title}
              </h2>
              <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-slate-300 sm:grid-cols-2">
                <p>
                  <strong>Author:</strong> {activeDossier.article.byline_author}
                </p>
                <p>
                  <strong>Submission Date:</strong>{' '}
                  <span className="font-mono-data">
                    {formatDateTime(activeDossier.article.submitted_at)}
                  </span>
                </p>
                <p>
                  <strong>AI Analysis Date:</strong>{' '}
                  <span className="font-mono-data">
                    {activeDossier.article.analyzed_at
                      ? formatDateTime(activeDossier.article.analyzed_at)
                      : 'Not yet analyzed'}
                  </span>
                </p>
                <p>
                  <strong>Target Publish:</strong>{' '}
                  <span className="font-mono-data">
                    {formatDateOnly(activeDossier.article.target_publish_date)}
                  </span>
                </p>
              </div>
            </div>
            <ArticleStatusBadge status={activeDossier.editorial_decision.status} />
          </div>

          {/* Preliminary AI Disclaimer */}
          <div className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-950 dark:border-blue-900/70 dark:bg-blue-950/35 dark:text-blue-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
            <p>{activeDossier.report_metadata.epistemic_disclaimer}</p>
          </div>

          {/* Scorecard */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              ['Total Claims', activeDossier.summary_metrics.total_claims],
              ['Verified', statusCounts.Verified ?? 0],
              ['Unsupported', statusCounts.Unsupported ?? 0],
              ['Contradicted', statusCounts.Contradicted ?? 0],
              ['Needs Review', statusCounts['Needs Further Review'] ?? 0],
              ['N/A (Opinion)', statusCounts['Not Applicable'] ?? 0],
              ['Missing Evidence', activeDossier.summary_metrics.claims_missing_evidence ?? 0],
            ].map(([label, val]) => (
              <div
                key={label}
                className="rounded-lg border border-slate-200 p-3 text-center dark:border-slate-800"
              >
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{label}</p>
                <p className="mt-1 font-mono-data text-lg font-bold">{val}</p>
              </div>
            ))}
          </div>

          {/* Claim-Check Table (Exact 6 Columns) */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Claim-Check Table
            </h3>

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <tr>
                    <th className="px-3.5 py-3 font-semibold">Claim</th>
                    <th className="px-3.5 py-3 font-semibold">Type</th>
                    <th className="px-3.5 py-3 font-semibold">Source</th>
                    <th className="px-3.5 py-3 font-semibold">Date</th>
                    <th className="px-3.5 py-3 font-semibold">Verification Status</th>
                    <th className="px-3.5 py-3 font-semibold">Editor Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {activeDossier.claims.map((claim) => {
                    const claimDates = (claim.dates || [])
                      .map((d) => d.raw_text || d)
                      .filter(Boolean);
                    const sourceDates = (claim.sources || [])
                      .map((s) =>
                        s.source_published_date ? `Src: ${s.source_published_date}` : null
                      )
                      .filter(Boolean);

                    return (
                      <tr key={claim.id} className="align-top">
                        <td className="px-3.5 py-3 max-w-xs space-y-1.5">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            <span className="font-mono-data text-slate-400 mr-1">
                              #{claim.sequence_number}
                            </span>
                            {claim.claim_text}
                          </p>
                          {claim.exact_quote && (
                            <p className="font-serif-editorial italic text-slate-600 dark:text-slate-300">
                              Exact quote: “{claim.exact_quote}”
                              {claim.quote_speaker ? ` — ${claim.quote_speaker}` : ''}
                            </p>
                          )}
                        </td>

                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <ClaimCategoryBadge category={claim.claim_type} />
                          <span className="sr-only">
                            {CLAIM_TYPE_LABELS[claim.claim_type] || claim.claim_type}
                          </span>
                        </td>

                        <td className="px-3.5 py-3 max-w-xs space-y-2">
                          {claim.sources?.length > 0 ? (
                            claim.sources.map((src) => (
                              <div
                                key={src.id}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-800/50 space-y-1"
                              >
                                <p className="font-semibold text-slate-800 dark:text-slate-100">
                                  [{src.stance}] {src.source_title} ({src.publisher_name})
                                </p>
                                <a
                                  href={src.source_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono-data text-[11px] text-blue-600 hover:underline dark:text-blue-400 break-all"
                                >
                                  <span>{src.source_url}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0" />
                                </a>
                                <div className="pt-0.5">
                                  <QualityTierBadge
                                    tier={src.quality_tier}
                                    score={src.rubric_score}
                                  />
                                </div>
                              </div>
                            ))
                          ) : claim.claim_type === 'opinion' ? (
                            <span className="text-slate-500">No source required (Opinion)</span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              MISSING EVIDENCE
                            </span>
                          )}
                        </td>

                        <td className="px-3.5 py-3 font-mono-data whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {[...claimDates, ...sourceDates].length > 0 ? (
                            <div className="space-y-1">
                              {[...claimDates, ...sourceDates].map((dt, idx) => (
                                <div key={idx}>{dt}</div>
                              ))}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>

                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge status={claim.verification_status} />
                        </td>

                        <td className="px-3.5 py-3 max-w-xs text-slate-600 dark:text-slate-300">
                          <p>{claim.verification_notes || 'No editor notes recorded.'}</p>
                          {claim.verified_by_name && (
                            <p className="mt-1 font-mono-data text-[10px] text-slate-400">
                              {claim.verified_by_name} · {formatDateTime(claim.verified_at)}
                            </p>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Human Final Editorial Decision */}
          <div className="border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p className="font-semibold">Final Human Editorial Decision</p>
            {activeDossier.editorial_decision.decided_by_name ? (
              <p className="mt-1">
                Decision:{' '}
                <strong className="uppercase">{activeDossier.editorial_decision.status}</strong> ·
                Editor: <strong>{activeDossier.editorial_decision.decided_by_name}</strong> ·
                Review Date: {formatDateTime(activeDossier.editorial_decision.decided_at)} —{' '}
                {activeDossier.editorial_decision.decision_notes}
              </p>
            ) : (
              <p className="mt-1 text-slate-500">Pending final human editorial sign-off.</p>
            )}
          </div>
        </article>
      )}
    </div>
  );
}
