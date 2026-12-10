import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Link2,
  PlusCircle,
  Pencil,
  Trash2,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useNewsroom } from '../context/NewsroomContext.jsx';
import { SOURCE_CATEGORIES } from '../data/mockNewsroomData.js';
import QualityTierBadge from '../components/QualityTierBadge.jsx';
import MockDataNotice from '../components/MockDataNotice.jsx';
import { EmptyState } from '../components/StateFeedback.jsx';
import { isValidHttpUrl } from '../utils/editorialHelpers.js';
import { evaluateSourceAssessment, RUBRIC_CRITERIA } from '../utils/sourceRubric.js';

const DEFAULT_BREAKDOWN = {
  reliability: 15,
  authority: 15,
  relevance: 15,
  publication_date: 15,
  supporting_evidence: 15,
};

const EMPTY_FORM = {
  source_url: '',
  source_title: '',
  publisher_name: '',
  source_published_date: '',
  stance: 'supports',
  source_category: 'official_government_record',
  quality_tier: 1,
  rubric_breakdown: { ...DEFAULT_BREAKDOWN },
  relevant_excerpt: '',
  quality_notes: '',
};

export default function EvidenceManagementPage() {
  const { articleId } = useParams();
  const { articles, previewUser, addClaimSource, updateClaimSource, removeClaimSource } =
    useNewsroom();

  const canEdit = ['editor', 'senior_editor', 'administrator'].includes(previewUser.role);

  const [selectedArticleId, setSelectedArticleId] = useState(
    articleId || articles[0]?.id || ''
  );
  const activeArticle =
    articles.find((a) => a.id === (articleId || selectedArticleId)) || articles[0];

  const [selectedClaimId, setSelectedClaimId] = useState(
    activeArticle?.claims[0]?.id || ''
  );

  useEffect(() => {
    if (activeArticle && !activeArticle.claims.some((c) => c.id === selectedClaimId)) {
      setSelectedClaimId(activeArticle.claims[0]?.id || '');
    }
  }, [activeArticle, selectedClaimId]);

  const activeClaim = activeArticle?.claims.find((c) => c.id === selectedClaimId) || null;

  const [editingSourceId, setEditingSourceId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [addedFeedback, setAddedFeedback] = useState('');

  const assessment = evaluateSourceAssessment({
    ...form,
    rubric_score: RUBRIC_CRITERIA.reduce(
      (sum, c) => sum + Number(form.rubric_breakdown[c.key] || 0),
      0
    ),
  });

  const validate = () => {
    const next = {};
    if (!isValidHttpUrl(form.source_url.trim())) {
      next.source_url = 'Enter a valid http:// or https:// URL.';
    }
    if (form.source_title.trim().length < 2) {
      next.source_title = 'Source title is required.';
    }
    if (form.publisher_name.trim().length < 2) {
      next.publisher_name = 'Publisher name is required.';
    }
    if (form.quality_notes.trim().length < 5) {
      next.quality_notes = 'Please add editor assessment notes (at least 5 characters).';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleStartEdit = (src) => {
    const baseEach = Math.round(Number(src.rubric_score ?? 60) / 5);
    setEditingSourceId(src.id);
    setAddedFeedback('');
    setErrors({});
    setForm({
      source_url: src.source_url || '',
      source_title: src.source_title || '',
      publisher_name: src.publisher_name || '',
      source_published_date: src.source_published_date || '',
      stance: src.stance || 'supports',
      source_category: src.source_category || 'official_government_record',
      quality_tier: Number(src.quality_tier || 2),
      rubric_breakdown: src.rubric_breakdown || {
        reliability: baseEach,
        authority: baseEach,
        relevance: baseEach,
        publication_date: baseEach,
        supporting_evidence: Math.max(0, Math.min(20, Number(src.rubric_score ?? 60) - baseEach * 4)),
      },
      relevant_excerpt: src.relevant_excerpt || '',
      quality_notes: src.quality_notes || src.editor_notes || '',
    });
  };

  const handleCancelEdit = () => {
    setEditingSourceId(null);
    setForm(EMPTY_FORM);
    setErrors({});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!activeArticle || !activeClaim || !canEdit || !validate()) return;
    setAddedFeedback('');

    const payload = {
      source_url: form.source_url.trim(),
      source_title: form.source_title.trim(),
      publisher_name: form.publisher_name.trim(),
      source_published_date: form.source_published_date || null,
      stance: form.stance,
      source_category: form.source_category,
      quality_tier: Number(form.quality_tier),
      rubric_score: assessment.computedScore,
      rubric_breakdown: form.rubric_breakdown,
      is_primary_source: Number(form.quality_tier) === 1,
      is_independent: Number(form.quality_tier) <= 2,
      has_conflict_of_interest: Number(form.quality_tier) === 3,
      relevant_excerpt: form.relevant_excerpt.trim(),
      quality_notes: form.quality_notes.trim(),
    };

    try {
      if (editingSourceId) {
        await updateClaimSource(activeArticle.id, activeClaim.id, editingSourceId, payload);
        setAddedFeedback('Updated attached source and recalculated rubric assessment.');
        setEditingSourceId(null);
      } else {
        await addClaimSource(activeArticle.id, activeClaim.id, payload);
        setAddedFeedback('Source URL attached to claim evidence ledger.');
      }
      setForm(EMPTY_FORM);
    } catch (err) {
      setErrors({
        source_url:
          err.response?.data?.error?.message || err.message || 'Failed to save source.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Evidence Management</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Attach, update, or remove multiple source URLs per claim and evaluate reliability using the 5-criterion rubric.
          </p>
        </div>
      </div>

      <MockDataNotice />

      {/* Selectors */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2">
        {!articleId && (
          <div>
            <label htmlFor="ev-article" className="block text-xs font-semibold mb-1.5">
              Article
            </label>
            <select
              id="ev-article"
              value={activeArticle?.id || ''}
              onChange={(e) => {
                setSelectedArticleId(e.target.value);
                handleCancelEdit();
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {articles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={articleId ? 'md:col-span-2' : ''}>
          <label htmlFor="ev-claim" className="block text-xs font-semibold mb-1.5">
            Target Claim
          </label>
          <select
            id="ev-claim"
            value={activeClaim?.id || ''}
            onChange={(e) => {
              setSelectedClaimId(e.target.value);
              handleCancelEdit();
            }}
            disabled={!activeArticle || activeArticle.claims.length === 0}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 disabled:opacity-50"
          >
            {(activeArticle?.claims || []).map((c) => (
              <option key={c.id} value={c.id}>
                #{c.sequence_number} ({c.verification_status}) — {c.claim_text.slice(0, 90)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!activeClaim ? (
        <EmptyState
          icon={Link2}
          title="No claims found for selected article"
          description="Select an article with extracted claims to attach editor-provided source URLs."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Existing Sources */}
          <div className="lg:col-span-6 space-y-3">
            <h2 className="text-base font-semibold">
              Attached Sources ({activeClaim.sources?.length || 0})
            </h2>

            {activeClaim.sources?.length > 0 ? (
              activeClaim.sources.map((src) => {
                const srcAssessment = evaluateSourceAssessment(src);
                return (
                  <div
                    key={src.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {src.source_title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {src.publisher_name} · Published:{' '}
                          <span className="font-mono-data">
                            {src.source_published_date || 'Unspecified'}
                          </span>{' '}
                          · Stance: <span className="font-semibold capitalize">{src.stance}</span>
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <QualityTierBadge tier={src.quality_tier} score={src.rubric_score} />
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(src)}
                              aria-label={`Edit source ${src.source_title}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/50 dark:hover:text-blue-400"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                removeClaimSource(activeArticle.id, activeClaim.id, src.id)
                              }
                              aria-label={`Remove source ${src.source_title}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <a
                      href={src.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono-data text-xs text-blue-600 hover:underline dark:text-blue-400 break-all"
                    >
                      <span>{src.source_url}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>

                    <div
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium ${
                        srcAssessment.tone === 'emerald'
                          ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : srcAssessment.tone === 'rose'
                            ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                            : 'bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                      }`}
                    >
                      Source Assessment: {srcAssessment.label}
                      {srcAssessment.missing.length > 0 &&
                        ` (Missing: ${srcAssessment.missing.join(', ')})`}
                    </div>

                    {src.relevant_excerpt && (
                      <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                        “{src.relevant_excerpt}”
                      </p>
                    )}

                    {(src.quality_notes || src.editor_notes) && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Editor Note: {src.quality_notes || src.editor_notes}
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <EmptyState
                icon={Link2}
                title="No sources attached yet"
                description="Use the form on the right to attach one or more editor-verified source URLs."
              />
            )}
          </div>

          {/* Add / Edit Evidence Form with 5-Criterion Rubric */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {editingSourceId ? (
                  <Pencil className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
                ) : (
                  <PlusCircle className="h-4.5 w-4.5 text-blue-600 dark:text-blue-400" />
                )}
                <h2 className="text-base font-semibold">
                  {editingSourceId ? 'Edit Attached Source' : 'Attach Editor Source URL'}
                </h2>
              </div>
              {editingSourceId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            {!canEdit && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                Only authenticated Editors, Senior Editors, or Administrators may add or modify claim sources.
              </div>
            )}

            <div>
              <label htmlFor="source-url" className="block text-xs font-semibold mb-1">
                Source URL <span className="text-rose-500">*</span>
              </label>
              <input
                id="source-url"
                type="url"
                disabled={!canEdit}
                value={form.source_url}
                onChange={(e) => setForm({ ...form, source_url: e.target.value })}
                placeholder="https://example.gov.in/official-release"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono-data text-xs focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 disabled:opacity-50"
              />
              {errors.source_url && (
                <p className="mt-1 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400">
                  <AlertCircle className="h-3.5 w-3.5" /> {errors.source_url}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="source-title" className="block text-xs font-semibold mb-1">
                  Source Title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="source-title"
                  type="text"
                  disabled={!canEdit}
                  value={form.source_title}
                  onChange={(e) => setForm({ ...form, source_title: e.target.value })}
                  placeholder="Official Press Notification"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                {errors.source_title && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.source_title}</p>
                )}
              </div>

              <div>
                <label htmlFor="publisher-name" className="block text-xs font-semibold mb-1">
                  Publisher / Institution <span className="text-rose-500">*</span>
                </label>
                <input
                  id="publisher-name"
                  type="text"
                  disabled={!canEdit}
                  value={form.publisher_name}
                  onChange={(e) => setForm({ ...form, publisher_name: e.target.value })}
                  placeholder="Press Information Bureau"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                {errors.publisher_name && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.publisher_name}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="source-stance" className="block text-xs font-semibold mb-1">
                  Stance
                </label>
                <select
                  id="source-stance"
                  disabled={!canEdit}
                  value={form.stance}
                  onChange={(e) => setForm({ ...form, stance: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="supports">Supports</option>
                  <option value="contradicts">Contradicts</option>
                  <option value="context">Provides Context</option>
                </select>
              </div>

              <div>
                <label htmlFor="quality-tier" className="block text-xs font-semibold mb-1">
                  Quality Tier
                </label>
                <select
                  id="quality-tier"
                  disabled={!canEdit}
                  value={form.quality_tier}
                  onChange={(e) => setForm({ ...form, quality_tier: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value={1}>Tier 1 (Primary)</option>
                  <option value={2}>Tier 2 (Reputable)</option>
                  <option value={3}>Tier 3 (Contextual)</option>
                  <option value={4}>Tier 4 (Unreliable)</option>
                </select>
              </div>

              <div>
                <label htmlFor="source-pub-date" className="block text-xs font-semibold mb-1">
                  Publication Date
                </label>
                <input
                  id="source-pub-date"
                  type="date"
                  disabled={!canEdit}
                  value={form.source_published_date}
                  onChange={(e) => setForm({ ...form, source_published_date: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label htmlFor="source-category" className="block text-xs font-semibold mb-1">
                Source Category
              </label>
              <select
                id="source-category"
                disabled={!canEdit}
                value={form.source_category}
                onChange={(e) => setForm({ ...form, source_category: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                {SOURCE_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* 5-Criterion Source Quality Rubric */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">5-Criterion Source Quality Rubric</span>
                <span className="font-mono-data text-xs font-bold text-blue-600 dark:text-blue-400">
                  {assessment.computedScore}/100
                </span>
              </div>

              <div className="space-y-2">
                {RUBRIC_CRITERIA.map((criterion) => (
                  <div key={criterion.key} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <label htmlFor={`rubric-${criterion.key}`} className="font-medium">
                        {criterion.label}
                      </label>
                      <span className="font-mono-data text-slate-500">
                        {form.rubric_breakdown[criterion.key]}/20
                      </span>
                    </div>
                    <input
                      id={`rubric-${criterion.key}`}
                      type="range"
                      min={0}
                      max={20}
                      disabled={!canEdit}
                      value={form.rubric_breakdown[criterion.key]}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          rubric_breakdown: {
                            ...form.rubric_breakdown,
                            [criterion.key]: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-blue-600"
                    />
                  </div>
                ))}
              </div>

              <div
                className={`flex items-start gap-2 rounded-lg border p-2.5 text-[11px] ${
                  assessment.adequate && assessment.tone === 'emerald'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : assessment.tone === 'rose'
                      ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                      : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{assessment.label}</p>
                  {assessment.missing.length > 0 && (
                    <p className="mt-0.5 opacity-90">
                      Provide {assessment.missing.join(', ')} before treating this source as documented support.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="relevant-excerpt" className="block text-xs font-semibold mb-1">
                Relevant Supporting / Contradicting Excerpt
              </label>
              <textarea
                id="relevant-excerpt"
                rows={2}
                disabled={!canEdit}
                value={form.relevant_excerpt}
                onChange={(e) => setForm({ ...form, relevant_excerpt: e.target.value })}
                placeholder="Key sentence or figure quoted from the external source..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label htmlFor="quality-notes" className="block text-xs font-semibold mb-1">
                Editor Notes <span className="text-rose-500">*</span>
              </label>
              <textarea
                id="quality-notes"
                rows={2}
                disabled={!canEdit}
                value={form.quality_notes}
                onChange={(e) => setForm({ ...form, quality_notes: e.target.value })}
                placeholder="Assess reliability, authority, relevance, publication date, and supporting evidence..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.quality_notes && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.quality_notes}</p>
              )}
            </div>

            {addedFeedback && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4" />
                <span>{addedFeedback}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canEdit}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {editingSourceId ? 'Save Source Updates' : 'Attach Source to Claim'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
