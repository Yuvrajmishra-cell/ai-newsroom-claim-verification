import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Sparkles,
  CheckSquare,
  Link2,
  FileSpreadsheet,
  CalendarClock,
  AlertTriangle,
  ShieldCheck,
  Ban,
  RotateCcw,
} from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import ArticleStatusBadge from '../components/ArticleStatusBadge.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { EmptyState } from '../components/StateFeedback.jsx';
import {
  countWords,
  evaluateApprovalReadiness,
  formatDateOnly,
  formatDateTime,
} from '../utils/editorialHelpers.js';

export default function ArticleDetailsPage() {
  const { articleId } = useParams();
  const {
    articles,
    isLiveMode,
    previewUser,
    runPreviewExtraction,
    resolveDateInconsistency,
    decideArticle,
  } = useNewsroom();
  const article = articles.find((a) => a.id === articleId);

  const [decisionNotes, setDecisionNotes] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [flagNotes, setFlagNotes] = useState({});
  const [flagError, setFlagError] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');

  const canEdit = ['editor', 'senior_editor', 'administrator'].includes(previewUser.role);
  const canOverrideFinalized = ['senior_editor', 'administrator'].includes(previewUser.role);
  const isDecisionLocked =
    ['approved', 'rejected'].includes(article?.article_status) && !canOverrideFinalized;

  if (!article) {
    return (
      <EmptyState
        title="Article not found"
        description="The requested draft could not be located in the current preview workspace."
        action={
          <Link
            to="/articles"
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            Back to Articles Queue
          </Link>
        }
      />
    );
  }

  const gate = evaluateApprovalReadiness(article);
  const allDates = article.claims.flatMap((c) => c.dates || []);
  const allNumbers = article.claims.flatMap((c) => c.numbers || []);

  const handleDecision = async (decision) => {
    setDecisionError('');
    if (decisionNotes.trim().length < 10) {
      setDecisionError('Please provide an editorial decision rationale (at least 10 characters).');
      return;
    }
    if (decision === 'approved' && !gate.canApprove) {
      setDecisionError('Approval is blocked until all editorial gate checks pass.');
      return;
    }
    try {
      await decideArticle(article.id, { decision, decision_notes: decisionNotes.trim() });
      setDecisionNotes('');
    } catch (err) {
      setDecisionError(
        err.response?.data?.error?.message || err.message || 'Unable to save editorial decision.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/articles"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Articles Queue</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/articles/${article.id}/analysis`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>AI Analysis</span>
          </Link>
          <Link
            to={`/articles/${article.id}/verify`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <CheckSquare className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Claim Verification</span>
          </Link>
          <Link
            to={`/articles/${article.id}/evidence`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>Evidence</span>
          </Link>
          <Link
            to={`/articles/${article.id}/report`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Report Preview</span>
          </Link>
        </div>
      </div>

      <MockDataNotice />

      {/* Header Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{article.title}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              By <span className="font-semibold text-slate-700 dark:text-slate-200">{article.byline_author}</span> ·{' '}
              {article.section_beat} ·{' '}
              <span className="font-mono-data">{countWords(article.raw_text)} words</span> ·{' '}
              Target publish: <span className="font-mono-data">{formatDateOnly(article.target_publish_date)}</span>
            </p>
          </div>
          <ArticleStatusBadge status={article.article_status} />
        </div>

        {article.claims.length === 0 && (
          <div className="mt-4 space-y-2">
            <div className="flex flex-col gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-blue-900/70 dark:bg-blue-950/30">
              <p className="text-xs text-blue-900 dark:text-blue-200">
                This draft has not been decomposed into claims yet. Run claim extraction (all extracted claims start as <span className="font-semibold">Pending</span>).
              </p>
              <button
                type="button"
                disabled={extracting}
                onClick={async () => {
                  setExtracting(true);
                  setExtractError('');
                  try {
                    await runPreviewExtraction(article.id);
                  } catch (err) {
                    setExtractError(
                      err.response?.data?.error?.message ||
                        err.message ||
                        'Failed to extract claims.'
                    );
                  } finally {
                    setExtracting(false);
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {extracting
                    ? 'Extracting Claims...'
                    : isLiveMode
                      ? 'Extract Claims with Gemini'
                      : 'Run Preview Claim Extraction'}
                </span>
              </button>
            </div>
            {extractError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{extractError}</p>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Raw Draft Prose & Date/Number Audit */}
        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Submitted Draft Copy ({article.submission_method === 'txt_upload' ? article.original_filename : 'Pasted Text'})
            </h2>
            <p className="font-serif-editorial text-base leading-7 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
              {article.raw_text}
            </p>
          </section>

          {/* Date Inconsistencies */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-semibold">Date & Quantitative Audit</h2>
            </div>

            {article.date_inconsistencies.length > 0 ? (
              <div className="mb-5 space-y-2.5">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  Flagged Date Inconsistencies ({article.date_inconsistencies.length})
                </p>
                {article.date_inconsistencies.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-900/70 dark:bg-amber-950/30"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {item.inconsistency_type.replaceAll('_', ' ')} ({item.severity})
                      </span>
                      <span className="font-mono-data rounded bg-white/80 px-2 py-0.5 text-[11px] dark:bg-slate-900">
                        {item.resolution_status}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{item.description}</p>
                    {item.resolution_notes && (
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Editor note: {item.resolution_notes}
                      </p>
                    )}

                    {canEdit && (
                      <div className="mt-2.5 flex flex-col gap-2 border-t border-amber-200/70 pt-2 dark:border-amber-900/50 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={flagNotes[item.id] ?? ''}
                          onChange={(e) =>
                            setFlagNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Investigation note (min 5 chars)..."
                          aria-label={`Resolution note for ${item.inconsistency_type}`}
                          className="flex-1 rounded border border-amber-300 bg-white px-2.5 py-1 text-xs text-slate-900 dark:border-amber-800 dark:bg-slate-900 dark:text-slate-100"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              setFlagError('');
                              const note = (flagNotes[item.id] || '').trim();
                              if (note.length < 5) {
                                setFlagError('Enter resolution notes (at least 5 characters).');
                                return;
                              }
                              await resolveDateInconsistency(article.id, item.id, {
                                resolution_status: 'confirmed_error',
                                resolution_notes: note,
                              });
                            }}
                            className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                          >
                            Confirm Error
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setFlagError('');
                              const note = (flagNotes[item.id] || '').trim();
                              if (note.length < 5) {
                                setFlagError('Enter resolution notes (at least 5 characters).');
                                return;
                              }
                              await resolveDateInconsistency(article.id, item.id, {
                                resolution_status: 'dismissed_contextual',
                                resolution_notes: note,
                              });
                            }}
                            className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                          >
                            Dismiss (OK)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                {flagError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{flagError}</p>
                )}
              </div>
            ) : (
              <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
                No date inconsistencies flagged for this draft.
              </p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-800/60">
                <p className="text-xs font-semibold mb-2">Extracted Dates ({allDates.length})</p>
                {allDates.length === 0 ? (
                  <p className="text-xs text-slate-500">None extracted yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {allDates.map((d, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="font-mono-data">{d.raw_text}</span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {d.normalized_date || d.precision_level}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-lg bg-slate-50 p-3.5 dark:bg-slate-800/60">
                <p className="text-xs font-semibold mb-2">Extracted Figures ({allNumbers.length})</p>
                {allNumbers.length === 0 ? (
                  <p className="text-xs text-slate-500">None extracted yet.</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {allNumbers.map((n, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="font-mono-data font-medium">{n.raw_text}</span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">
                          {n.metric_context}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Right: Claims Summary & Human Publication Gate */}
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold mb-3">Human Publication Gate</h2>

            <div className="space-y-2 text-xs mb-4">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Total Claims</span>
                <span className="font-mono-data font-semibold">{gate.stats.total}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Verified</span>
                <span className="font-mono-data font-semibold text-emerald-600 dark:text-emerald-400">
                  {gate.stats.verified}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Pending / Needs Review</span>
                <span className="font-mono-data font-semibold">
                  {gate.stats.pending + gate.stats.needsFurtherReview}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Unsupported / Contradicted</span>
                <span className="font-mono-data font-semibold text-rose-600 dark:text-rose-400">
                  {gate.stats.unsupported + gate.stats.contradicted}
                </span>
              </div>
            </div>

            {gate.blockers.length > 0 ? (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/30 dark:text-amber-200">
                <p className="font-semibold mb-1">Approval Blocked:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {gate.blockers.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200">
                All editorial checks pass. Ready for human sign-off.
              </div>
            )}

            {article.decided_by_name && (
              <div className="mb-4 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
                <p className="font-semibold">Last Decision: {article.article_status}</p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{article.decision_notes}</p>
                <p className="mt-1 font-mono-data text-[11px] text-slate-400">
                  {article.decided_by_name} · {formatDateTime(article.decided_at)}
                </p>
              </div>
            )}

            {!canEdit ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only an authorized Editor, Senior Editor, or Administrator may sign off on publication decisions.
              </p>
            ) : isDecisionLocked ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                This article is finalized as <span className="font-semibold uppercase">{article.article_status}</span>. Only a Senior Editor or Administrator can override finalized decisions.
              </p>
            ) : (
              <div className="space-y-3">
                <label htmlFor="decision-notes" className="block text-xs font-semibold">
                  Editorial Sign-Off Rationale
                </label>
                <textarea
                  id="decision-notes"
                  rows={3}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Document final approval or revision instructions..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                {decisionError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{decisionError}</p>
                )}

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    disabled={!gate.canApprove}
                    onClick={() => handleDecision('approved')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Approve Article</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('revision_requested')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Request Revision</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecision('rejected')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>Reject Article</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold mb-3">Claim Status Snapshot</h2>
            <div className="space-y-2">
              {article.claims.map((claim) => (
                <div
                  key={claim.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                >
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    #{claim.sequence_number} {claim.claim_text}
                  </span>
                  <StatusBadge status={claim.verification_status} />
                </div>
              ))}
              {article.claims.length === 0 && (
                <p className="text-xs text-slate-500">No claims extracted yet.</p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold mb-3">Editorial Audit Trail</h2>
            {(article.activity_logs || article.editorial_audit_logs || []).length > 0 ? (
              <ul className="space-y-2 text-xs">
                {(article.activity_logs || article.editorial_audit_logs).slice(0, 8).map((log) => (
                  <li
                    key={log.id}
                    className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                  >
                    <p className="font-semibold capitalize">
                      {log.action_type.replaceAll('_', ' ')}
                    </p>
                    {log.notes && (
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{log.notes}</p>
                    )}
                    <p className="mt-0.5 font-mono-data text-[10px] text-slate-400">
                      {formatDateTime(log.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500">
                Audit log entries appear here once database persistence is active.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
