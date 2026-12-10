import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_MOCK_ARTICLES,
  INITIAL_RECENT_ACTIVITY,
} from '../data/mockNewsroomData.js';
import { useAuth } from './AuthContext.jsx';
import {
  addClaimSourceApi,
  analyzeArticleApi,
  createArticleJsonApi,
  createArticleTxtApi,
  decideArticleApi,
  getArticleByIdApi,
  listArticlesApi,
  removeClaimSourceApi,
  resolveDateInconsistencyApi,
  updateClaimApi,
  updateClaimSourceApi,
  verifyClaimApi,
} from '../services/newsroomApi.js';

const NewsroomContext = createContext(null);

const DEFAULT_PREVIEW_SESSION = {
  isAuthenticated: false,
  isPreviewSession: true,
  name: 'Guest (Unconfigured)',
  email: 'Not signed in',
  role: 'editor',
};

/**
 * Unified workspace state provider:
 * - When Supabase Auth + session are active (`isLiveMode === true`), uses real
 *   Express + Supabase PostgreSQL endpoints with ZERO mock database fallback.
 * - When Supabase credentials are not yet provided (`authConfigured === false`),
 *   exposes local read-only/preview inspection clearly labeled as unconfigured.
 */
export function NewsroomProvider({ children }) {
  const { authConfigured, session, profile, signOut } = useAuth();
  const isLiveMode = Boolean(authConfigured && session);

  const [articles, setArticles] = useState(() =>
    authConfigured ? [] : INITIAL_MOCK_ARTICLES
  );
  const [recentActivity, setRecentActivity] = useState(() =>
    authConfigured ? [] : INITIAL_RECENT_ACTIVITY
  );
  const [loadingArticles, setLoadingArticles] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [previewUser, setPreviewUser] = useState(DEFAULT_PREVIEW_SESSION);

  const refreshLiveArticles = useCallback(async () => {
    if (!isLiveMode) return;
    setLoadingArticles(true);
    setApiError(null);
    try {
      const listResult = await listArticlesApi({ limit: 50 });
      const detailed = await Promise.all(
        (listResult.items || []).map((item) => getArticleByIdApi(item.id))
      );
      setArticles(detailed);

      const logs = detailed
        .flatMap((art) =>
          (art.activity_logs || []).map((log) => ({
            id: log.id,
            type: log.action_type,
            actor: log.actor_id,
            action: `${log.action_type.replaceAll('_', ' ')} — ${art.title}`,
            detail: log.notes || log.new_value || '',
            timestamp: log.created_at,
            articleId: art.id,
          }))
        )
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

      setRecentActivity(logs);
    } catch (err) {
      setApiError(
        err.response?.data?.error?.message ||
          err.message ||
          'Failed to load articles from Supabase backend.'
      );
    } finally {
      setLoadingArticles(false);
    }
  }, [isLiveMode]);

  useEffect(() => {
    if (isLiveMode) {
      refreshLiveArticles();
    } else if (authConfigured && !session) {
      setArticles([]);
      setRecentActivity([]);
    }
  }, [isLiveMode, authConfigured, session, refreshLiveArticles]);

  const activeUser = isLiveMode
    ? {
        isAuthenticated: true,
        isPreviewSession: false,
        name: profile?.full_name || session?.user?.email || 'Authenticated Editor',
        email: profile?.email || session?.user?.email || '',
        role: profile?.role || 'editor',
      }
    : previewUser;

  const prependActivity = (entry) => {
    setRecentActivity((prev) => [
      {
        id: `act-${Date.now()}`,
        timestamp: new Date().toISOString(),
        ...entry,
      },
      ...prev,
    ]);
  };

  const signInPreview = ({ name, email, role }) => {
    if (authConfigured) return;
    setPreviewUser({
      isAuthenticated: true,
      isPreviewSession: true,
      name: name.trim(),
      email: email.trim(),
      role,
    });
  };

  const signOutPreview = async () => {
    if (authConfigured) {
      await signOut();
      return;
    }
    setPreviewUser(DEFAULT_PREVIEW_SESSION);
  };

  const submitArticlePreview = async ({
    title,
    byline_author,
    section_beat,
    target_publish_date,
    submission_method,
    original_filename,
    raw_text,
    fileObject,
  }) => {
    if (isLiveMode) {
      let created;
      if (submission_method === 'txt_upload' && fileObject) {
        const fd = new FormData();
        fd.append('title', title.trim());
        if (byline_author) fd.append('byline_author', byline_author.trim());
        fd.append('section_beat', section_beat || 'General');
        fd.append('target_publish_date', target_publish_date);
        fd.append('file', fileObject);
        created = await createArticleTxtApi(fd);
      } else {
        created = await createArticleJsonApi({
          title: title.trim(),
          byline_author: byline_author.trim(),
          section_beat: section_beat || 'General',
          target_publish_date,
          raw_text: raw_text.trim(),
        });
      }
      await refreshLiveArticles();
      return created;
    }

    const newId = `art-${Date.now()}`;
    const newArticle = {
      id: newId,
      title: title.trim(),
      byline_author: byline_author.trim(),
      section_beat: section_beat || 'General',
      submission_method,
      original_filename: original_filename || null,
      target_publish_date: target_publish_date || new Date().toISOString().slice(0, 10),
      article_status: 'draft_submitted',
      created_at: new Date().toISOString(),
      decided_by_name: null,
      decided_at: null,
      decision_notes: null,
      raw_text: raw_text.trim(),
      date_inconsistencies: [],
      claims: [],
    };

    setArticles((prev) => [newArticle, ...prev]);
    prependActivity({
      type: 'submitted',
      actor: activeUser.name || byline_author,
      action: `Submitted draft "${newArticle.title}" (Local Preview)`,
      detail: `${submission_method === 'txt_upload' ? '.txt upload' : 'Pasted text'} · ${newArticle.raw_text.split(/\s+/).length} words`,
      articleId: newId,
    });
    return newArticle;
  };

  const runPreviewExtraction = async (articleId) => {
    if (isLiveMode) {
      await analyzeArticleApi(articleId, false);
      await refreshLiveArticles();
      return;
    }

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;

        const sentences = article.raw_text
          .split(/(?<=[.!?])\s+/)
          .map((s) => s.trim())
          .filter((s) => s.length > 10);

        const generatedClaims = (sentences.length > 0 ? sentences : [article.raw_text]).map(
          (sentence, idx) => {
            const quoteMatch = sentence.match(/"([^"]+)"/);
            const hasOpinionCue = /\b(criticized|argued|expect|believes|optimistic|rushed|should)\b/i.test(
              sentence
            );
            const claimType = quoteMatch
              ? 'quotation'
              : hasOpinionCue
                ? 'opinion'
                : 'verifiable_fact';

            return {
              id: `clm-${Date.now()}-${idx + 1}`,
              sequence_number: idx + 1,
              claim_text: sentence,
              claim_type: claimType,
              exact_quote: quoteMatch ? quoteMatch[1] : null,
              quote_speaker: quoteMatch ? 'Attributed in draft (verify speaker)' : null,
              quote_integrity_ok: quoteMatch ? article.raw_text.includes(quoteMatch[1]) : true,
              ai_triage_confidence: 0.9,
              verification_status: 'Pending',
              verification_notes: null,
              verified_by_name: null,
              verified_at: null,
              dates: [],
              numbers: [],
              sources: [],
            };
          }
        );

        return {
          ...article,
          article_status: 'in_review',
          claims: generatedClaims,
        };
      })
    );
  };

  const addClaimSource = async (articleId, claimId, sourcePayload) => {
    if (isLiveMode) {
      await addClaimSourceApi(claimId, sourcePayload);
      await refreshLiveArticles();
      return;
    }

    const newSource = {
      id: `src-${Date.now()}`,
      ...sourcePayload,
    };

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;
        return {
          ...article,
          claims: article.claims.map((claim) =>
            claim.id === claimId
              ? { ...claim, sources: [...claim.sources, newSource] }
              : claim
          ),
        };
      })
    );
  };

  const removeClaimSource = async (articleId, claimId, sourceId) => {
    if (isLiveMode) {
      await removeClaimSourceApi(claimId, sourceId);
      await refreshLiveArticles();
      return;
    }

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;
        return {
          ...article,
          claims: article.claims.map((claim) =>
            claim.id === claimId
              ? { ...claim, sources: claim.sources.filter((s) => s.id !== sourceId) }
              : claim
          ),
        };
      })
    );
  };

  const updateClaimSource = async (articleId, claimId, sourceId, sourceUpdates) => {
    if (isLiveMode) {
      await updateClaimSourceApi(claimId, sourceId, sourceUpdates);
      await refreshLiveArticles();
      return;
    }

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;
        return {
          ...article,
          claims: article.claims.map((claim) =>
            claim.id === claimId
              ? {
                  ...claim,
                  sources: claim.sources.map((s) =>
                    s.id === sourceId ? { ...s, ...sourceUpdates } : s
                  ),
                }
              : claim
          ),
        };
      })
    );
  };

  const resolveDateInconsistency = async (
    articleId,
    inconsistencyId,
    { resolution_status, resolution_notes }
  ) => {
    if (isLiveMode) {
      await resolveDateInconsistencyApi(inconsistencyId, {
        resolution_status,
        resolution_notes,
      });
      await refreshLiveArticles();
      return;
    }

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;
        return {
          ...article,
          date_inconsistencies: (article.date_inconsistencies || []).map((flag) =>
            flag.id === inconsistencyId
              ? {
                  ...flag,
                  resolution_status,
                  resolution_notes,
                  resolved_by: activeUser.name,
                  resolved_at: new Date().toISOString(),
                }
              : flag
          ),
        };
      })
    );
  };

  const updateClaimVerification = async (
    articleId,
    claimId,
    { verification_status, verification_notes, claim_type }
  ) => {
    if (isLiveMode) {
      const targetArticle = articles.find((a) => a.id === articleId);
      const targetClaim = targetArticle?.claims.find((c) => c.id === claimId);
      if (claim_type && targetClaim && claim_type !== targetClaim.claim_type) {
        await updateClaimApi(claimId, { claim_type });
      }
      await verifyClaimApi(claimId, { verification_status, verification_notes });
      await refreshLiveArticles();
      return;
    }

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;
        return {
          ...article,
          claims: article.claims.map((claim) => {
            if (claim.id !== claimId) return claim;
            return {
              ...claim,
              claim_type: claim_type || claim.claim_type,
              verification_status,
              verification_notes,
              verified_by_name:
                verification_status === 'Pending' ? null : activeUser.name,
              verified_at:
                verification_status === 'Pending' ? null : new Date().toISOString(),
            };
          }),
        };
      })
    );
  };

  const decideArticle = async (articleId, { decision, decision_notes }) => {
    if (isLiveMode) {
      await decideArticleApi(articleId, { decision, decision_notes });
      await refreshLiveArticles();
      return;
    }

    setArticles((prev) =>
      prev.map((article) => {
        if (article.id !== articleId) return article;
        return {
          ...article,
          article_status: decision,
          decided_by_name: activeUser.name,
          decided_at: new Date().toISOString(),
          decision_notes,
        };
      })
    );
  };

  const metrics = useMemo(() => {
    const totalArticles = articles.length;
    const pendingArticles = articles.filter((a) =>
      ['draft_submitted', 'in_review', 'revision_requested'].includes(a.article_status)
    ).length;

    const allClaims = articles.flatMap((a) => a.claims || []);
    const totalClaims = allClaims.length;
    const verifiedClaims = allClaims.filter((c) => c.verification_status === 'Verified').length;
    const unsupportedClaims = allClaims.filter(
      (c) => c.verification_status === 'Unsupported'
    ).length;
    const contradictedClaims = allClaims.filter(
      (c) => c.verification_status === 'Contradicted'
    ).length;

    return {
      totalArticles,
      pendingArticles,
      totalClaims,
      verifiedClaims,
      unsupportedClaims,
      contradictedClaims,
    };
  }, [articles]);

  const value = {
    isLiveMode,
    authConfigured,
    loadingArticles,
    apiError,
    articles,
    recentActivity,
    previewUser: activeUser,
    metrics,
    refreshLiveArticles,
    signInPreview,
    signOutPreview,
    submitArticlePreview,
    runPreviewExtraction,
    addClaimSource,
    updateClaimSource,
    removeClaimSource,
    resolveDateInconsistency,
    updateClaimVerification,
    decideArticle,
  };

  return <NewsroomContext.Provider value={value}>{children}</NewsroomContext.Provider>;
}

export function useNewsroom() {
  const ctx = useContext(NewsroomContext);
  if (!ctx) {
    throw new Error('useNewsroom must be used within a NewsroomProvider');
  }
  return ctx;
}
