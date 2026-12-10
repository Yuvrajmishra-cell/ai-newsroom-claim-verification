import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckSquare,
  AlertCircle,
  ExternalLink,
  Quote,
  Link2,
  CheckCircle2,
} from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { CLAIM_CATEGORIES, VERIFICATION_STATUSES } from '../data/mockNewsroomData.js';
import StatusBadge from '../components/StatusBadge.jsx';
import ClaimCategoryBadge from '../components/ClaimCategoryBadge.jsx';
import QualityTierBadge from '../components/QualityTierBadge.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { EmptyState } from '../components/StateFeedback.jsx';

export default function ClaimVerificationPage() {
  const { articleId } = useParams();
  const { articles, previewUser, updateClaimVerification } = useNewsroom();
  const canVerify = ['editor', 'senior_editor', 'administrator'].includes(previewUser.role);

  const [selectedArticleId, setSelectedArticleId] = useState(
    articleId || articles[0]?.id || ''
  );
  const activeArticle =
    articles.find((a) => a.id === (articleId || selectedArticleId)) || articles[0];

  const [selectedClaimId, setSelectedClaimId] = useState(
    activeArticle?.claims[0]?.id || ''
  );
  const [statusFilter, setStatusFilter] = useState('all');
  const [claimType, setClaimType] = useState('verifiable_fact');
  const [statusValue, setStatusValue] = useState('Pending');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');

  useEffect(() => {
    if (activeArticle && !activeArticle.claims.some((c) => c.id === selectedClaimId)) {
      setSelectedClaimId(activeArticle.claims[0]?.id || '');
    }
  }, [activeArticle, selectedClaimId]);

  const activeClaim = activeArticle?.claims.find((c) => c.id === selectedClaimId) || null;

  useEffect(() => {
    if (activeClaim) {
      setClaimType(activeClaim.claim_type);
      setStatusValue(activeClaim.verification_status);
      setNotes(activeClaim.verification_notes || '');
      setFormError('');
      setSavedMessage('');
    }
  }, [activeClaim]);

  const visibleClaims = (activeArticle?.claims || []).filter((c) => {
    if (statusFilter === 'all') return true;
    if (statusFilter === 'flagged') {
      return ['Unsupported', 'Contradicted'].includes(c.verification_status);
    }
    return c.verification_status === statusFilter;
  });

  const handleSaveVerification = async (e) => {
    e.preventDefault();
    if (!activeArticle || !activeClaim) return;

    setFormError('');
    setSavedMessage('');

    const hasTier1to3Support = (activeClaim.sources || []).some(
      (s) => s.stance === 'supports' && s.quality_tier <= 3
    );

    if (statusValue === 'Verified' && !hasTier1to3Support) {
      setFormError(
        'Editorial Rule: Marking a claim Verified requires at least one supporting Tier 1–3 editor-provided source URL.'
      );
      return;
    }

    if (statusValue === 'Not Applicable' && claimType !== 'opinion') {
      setFormError('Not Applicable is restricted to Opinion claims.');
      return;
    }

    if (statusValue !== 'Pending' && notes.trim().length < 5) {
      setFormError('Editor review notes (at least 5 characters) are required when verifying.');
      return;
    }

    try {
      await updateClaimVerification(activeArticle.id, activeClaim.id, {
        claim_type: claimType,
        verification_status: statusValue,
        verification_notes: notes.trim(),
      });
      setSavedMessage(`Claim #${activeClaim.sequence_number} saved as ${statusValue}.`);
    } catch (err) {
      setFormError(
        err.response?.data?.error?.message || err.message || 'Failed to save verification.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Claim Verification Workbench</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manually inspect extracted claims, validate exact quotes, and record human verification statuses.
          </p>
        </div>

        {!articleId && (
          <div className="w-full sm:w-80">
            <select
              value={activeArticle?.id || ''}
              onChange={(e) => setSelectedArticleId(e.target.value)}
              aria-label="Select article to verify"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <MockDataNotice />

      {!activeArticle || activeArticle.claims.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No claims available for verification"
          description="This article has no decomposed claims yet. Visit AI Analysis or Article Details to run preview claim extraction."
          action={
            activeArticle && (
              <Link
                to={`/articles/${activeArticle.id}`}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Open Article Details
              </Link>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Pane: Claim List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Claims ({visibleClaims.length})
              </span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter claims by status"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="all">All Statuses</option>
                <option value="flagged">Flagged (Unsupported / Contradicted)</option>
                {VERIFICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              {visibleClaims.map((claim) => {
                const isSelected = claim.id === activeClaim?.id;
                return (
                  <button
                    key={claim.id}
                    type="button"
                    onClick={() => setSelectedClaimId(claim.id)}
                    className={`w-full text-left rounded-xl border p-4 transition ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 ring-2 ring-blue-500/20 dark:border-blue-500 dark:bg-blue-950/25'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <ClaimCategoryBadge category={claim.claim_type} />
                      <StatusBadge status={claim.verification_status} />
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-3">
                      #{claim.sequence_number}. {claim.claim_text}
                    </p>
                    <p className="mt-2 font-mono-data text-[11px] text-slate-500 dark:text-slate-400">
                      {claim.sources?.length || 0} source(s) attached
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Manual Verification Form */}
          <div className="lg:col-span-7">
            {activeClaim ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <p className="font-mono-data text-xs text-slate-500">
                      Claim #{activeClaim.sequence_number} · {activeArticle.title}
                    </p>
                    <h2 className="mt-1 text-base font-semibold leading-snug">
                      {activeClaim.claim_text}
                    </h2>
                  </div>
                  <StatusBadge status={activeClaim.verification_status} />
                </div>

                {activeClaim.exact_quote && (
                  <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3.5 text-xs dark:border-teal-900/60 dark:bg-teal-950/30">
                    <div className="flex items-center justify-between gap-2 font-semibold text-teal-900 dark:text-teal-200">
                      <span className="inline-flex items-center gap-1.5">
                        <Quote className="h-3.5 w-3.5" />
                        Preserved Exact Quotation
                      </span>
                      <span className="font-mono-data">
                        {activeClaim.quote_integrity_ok ? 'Verbatim Match OK' : 'Drift Warning'}
                      </span>
                    </div>
                    <p className="mt-1.5 font-serif-editorial text-sm italic text-teal-950 dark:text-teal-100">
                      “{activeClaim.exact_quote}”
                    </p>
                    <p className="mt-1 text-teal-800 dark:text-teal-300">
                      Speaker: {activeClaim.quote_speaker}
                    </p>
                  </div>
                )}

                {/* Attached Sources */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Attached Editor Sources ({activeClaim.sources?.length || 0})
                    </h3>
                    <Link
                      to={`/articles/${activeArticle.id}/evidence`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Manage Sources</span>
                    </Link>
                  </div>

                  {activeClaim.sources?.length > 0 ? (
                    <div className="space-y-2">
                      {activeClaim.sources.map((src) => (
                        <div
                          key={src.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {src.source_title} ({src.publisher_name})
                            </span>
                            <QualityTierBadge tier={src.quality_tier} score={src.rubric_score} />
                          </div>
                          <a
                            href={src.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 font-mono-data text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <span>{src.source_url}</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                          {src.relevant_excerpt && (
                            <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                              “{src.relevant_excerpt}”
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-slate-700">
                      No source URLs attached yet. Attach a Tier 1–3 supporting source before marking Verified.
                    </p>
                  )}
                </div>

                {/* Manual Verification Form */}
                <form onSubmit={handleSaveVerification} className="space-y-4 border-t border-slate-200 pt-4 dark:border-slate-800">
                  {typeof activeClaim.ai_triage_confidence === 'number' && (
                    <p className="font-mono-data text-[11px] text-slate-500 dark:text-slate-400">
                      Informational AI Triage Score: {(activeClaim.ai_triage_confidence * 100).toFixed(0)}% (Does not authorize verification or publication)
                    </p>
                  )}
                  {!canVerify && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                      Only an authorized Editor, Senior Editor, or Administrator may assign final verification statuses.
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="claim-category-select" className="block text-xs font-semibold mb-1.5">
                        Claim Category
                      </label>
                      <select
                        id="claim-category-select"
                        value={claimType}
                        onChange={(e) => setClaimType(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                      >
                        {CLAIM_CATEGORIES.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="verification-status-select" className="block text-xs font-semibold mb-1.5">
                        Manual Verification Status
                      </label>
                      <select
                        id="verification-status-select"
                        value={statusValue}
                        onChange={(e) => setStatusValue(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                      >
                        {VERIFICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="editor-review-notes" className="block text-xs font-semibold mb-1.5">
                      Editor Review Notes <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="editor-review-notes"
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Explain which evidence supports, contradicts, or fails to substantiate this claim..."
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  {formError && (
                    <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {savedMessage && (
                    <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>{savedMessage}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!canVerify}
                      className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      Save Human Verification
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <EmptyState title="Select a claim" description="Choose a claim from the left column to review." />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
