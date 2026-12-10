import { getSupabaseAdminClient } from '../config/supabase.js';
import { AppError } from '../utils/appError.js';

const handleDbError = (error, fallbackMessage) => {
  if (!error) return;
  if (error.message === 'CLAIMS_ALREADY_EXTRACTED') {
    throw new AppError({
      statusCode: 409,
      code: 'CLAIMS_ALREADY_EXTRACTED',
      message:
        'Claims already exist for this article. Pass replace_existing=true to re-extract.',
    });
  }
  throw new AppError({
    statusCode: error.code === '23505' ? 409 : 502,
    code: error.code === '23505' ? 'DUPLICATE_RECORD' : 'DATABASE_ERROR',
    message: error.message || fallbackMessage,
    details: error.details || null,
  });
};

const mapClaimWithEvidence = (claimRow) => {
  const evidenceRows = claimRow.claim_evidence || [];
  const mappedSources = evidenceRows.map((ev) => ({
    id: ev.id,
    evidence_id: ev.id,
    source_id: ev.source_id,
    claim_id: ev.claim_id,
    stance: ev.stance,
    relevant_excerpt: ev.relevant_excerpt,
    editor_notes: ev.editor_notes,
    added_by: ev.added_by,
    created_at: ev.created_at,
    ...(ev.sources || {}),
  }));

  return {
    ...claimRow,
    sources: mappedSources,
    dates: claimRow.extracted_dates || [],
    numbers: claimRow.extracted_numbers || [],
  };
};

/**
 * Supabase PostgreSQL persistence gateway implementing the 7 core tables
 * (profiles, articles, claims, sources, claim_evidence, verifications, activity_logs)
 * plus extracted_dates, extracted_numbers, and date_inconsistencies.
 */
export const createSupabaseRepository = ({ client: injectedClient } = {}) => {
  const requireSupabase = () => {
    const client = injectedClient || getSupabaseAdminClient();
    if (!client) {
      throw new AppError({
        statusCode: 503,
        code: 'DATABASE_NOT_CONFIGURED',
        message:
          'Database persistence requires SUPABASE_URL and SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY) in server/.env.',
      });
    }
    return client;
  };

  return {
  async getProfilesByIds(userIds = []) {
    const uniqueIds = [...new Set((userIds || []).filter(Boolean))];
    if (uniqueIds.length === 0) return [];
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role')
      .in('id', uniqueIds);
    handleDbError(error, 'Failed to resolve editor profiles.');
    return data || [];
  },

  async createArticle(articlePayload) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('articles')
      .insert(articlePayload)
      .select('*')
      .single();
    handleDbError(error, 'Failed to create article.');
    return data;
  },

  async listArticles({ status, search, submittedBy, page = 1, limit = 20 }) {
    const supabase = requireSupabase();
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('articles')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (submittedBy) query = query.eq('submitted_by', submittedBy);
    if (status) query = query.eq('article_status', status);
    if (search) {
      const sanitizedSearch = search.replace(/[%_,()]/g, '').trim();
      if (sanitizedSearch) {
        query = query.ilike('title', `%${sanitizedSearch}%`);
      }
    }

    const { data, error, count } = await query;
    handleDbError(error, 'Failed to list articles.');

    return { items: data || [], page, limit, total: count ?? (data || []).length };
  },

  async getArticleById(articleId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('articles')
      .select('*')
      .eq('id', articleId)
      .maybeSingle();
    handleDbError(error, 'Failed to fetch article.');
    return data;
  },

  async updateArticle(articleId, updates) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('articles')
      .update(updates)
      .eq('id', articleId)
      .select('*')
      .maybeSingle();
    handleDbError(error, 'Failed to update article.');
    return data;
  },

  async deleteArticle(articleId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('articles')
      .delete()
      .eq('id', articleId)
      .select('*')
      .maybeSingle();
    handleDbError(error, 'Failed to delete article.');
    return data;
  },

  async replaceArticleAnalysis(articleId, { claims, dateInconsistencies, aiModelUsed, replaceExisting = false }) {
    const supabase = requireSupabase();
    const { data, error } = await supabase.rpc('replace_article_analysis', {
      p_article_id: articleId,
      p_claims: claims,
      p_date_inconsistencies: dateInconsistencies,
      p_ai_model_used: aiModelUsed || null,
      p_replace_existing: replaceExisting,
    });
    handleDbError(error, 'Failed to save article analysis.');
    return {
      claims: data?.claims || [],
      dateInconsistencies: data?.date_inconsistencies || [],
    };
  },

  async getClaimsByArticleId(articleId, filters = {}) {
    const supabase = requireSupabase();
    let query = supabase
      .from('claims')
      .select('*, claim_evidence(*, sources(*)), extracted_dates(*), extracted_numbers(*)')
      .eq('article_id', articleId)
      .order('sequence_number', { ascending: true });

    if (filters.claim_type) query = query.eq('claim_type', filters.claim_type);
    if (filters.verification_status) {
      query = query.eq('verification_status', filters.verification_status);
    }

    const { data, error } = await query;
    handleDbError(error, 'Failed to fetch claims.');
    return (data || []).map(mapClaimWithEvidence);
  },

  async getClaimById(claimId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('claims')
      .select('*, claim_evidence(*, sources(*)), extracted_dates(*), extracted_numbers(*)')
      .eq('id', claimId)
      .maybeSingle();
    handleDbError(error, 'Failed to fetch claim.');
    return data ? mapClaimWithEvidence(data) : null;
  },

  async updateClaim(claimId, updates) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('claims')
      .update(updates)
      .eq('id', claimId)
      .select('*')
      .maybeSingle();
    handleDbError(error, 'Failed to update claim.');
    return data;
  },

  async listClaimSources(claimId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('claim_evidence')
      .select('*, sources(*)')
      .eq('claim_id', claimId)
      .order('created_at', { ascending: true });
    handleDbError(error, 'Failed to list claim evidence.');

    return (data || []).map((ev) => ({
      id: ev.id,
      evidence_id: ev.id,
      source_id: ev.source_id,
      claim_id: ev.claim_id,
      stance: ev.stance,
      relevant_excerpt: ev.relevant_excerpt,
      editor_notes: ev.editor_notes,
      added_by: ev.added_by,
      created_at: ev.created_at,
      ...(ev.sources || {}),
    }));
  },

  /**
   * Upserts reusable source into `sources` by source_url (allowing multiple claims
   * per source) and links it to the claim in `claim_evidence` (allowing multiple
   * sources per claim).
   */
  async addClaimSource(claimId, payload) {
    const supabase = requireSupabase();

    const { data: existingSource, error: findErr } = await supabase
      .from('sources')
      .select('*')
      .eq('source_url', payload.source_url)
      .maybeSingle();
    handleDbError(findErr, 'Failed to check existing source.');

    let sourceRow = existingSource;
    if (!sourceRow) {
      const { data: insertedSource, error: insSourceErr } = await supabase
        .from('sources')
        .insert({
          added_by: payload.added_by,
          source_url: payload.source_url,
          source_title: payload.source_title,
          publisher_name: payload.publisher_name,
          source_published_date: payload.source_published_date || null,
          quality_tier: payload.quality_tier,
          source_category: payload.source_category,
          is_primary_source: Boolean(payload.is_primary_source),
          is_independent: payload.is_independent !== false,
          has_conflict_of_interest: Boolean(payload.has_conflict_of_interest),
          rubric_score: payload.rubric_score,
          quality_notes: payload.quality_notes || null,
        })
        .select('*')
        .single();
      handleDbError(insSourceErr, 'Failed to create source record.');
      sourceRow = insertedSource;
    }

    const { data: evidenceRow, error: linkErr } = await supabase
      .from('claim_evidence')
      .insert({
        claim_id: claimId,
        source_id: sourceRow.id,
        added_by: payload.added_by,
        stance: payload.stance,
        relevant_excerpt: payload.relevant_excerpt || null,
        editor_notes: payload.quality_notes || null,
      })
      .select('*')
      .single();
    handleDbError(linkErr, 'Failed to link source to claim.');

    return {
      ...sourceRow,
      id: evidenceRow.id,
      evidence_id: evidenceRow.id,
      source_id: sourceRow.id,
      claim_id: claimId,
      stance: evidenceRow.stance,
      relevant_excerpt: evidenceRow.relevant_excerpt,
      editor_notes: evidenceRow.editor_notes,
    };
  },

  async deleteClaimSource(claimId, evidenceOrSourceId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('claim_evidence')
      .delete()
      .eq('claim_id', claimId)
      .or(`id.eq.${evidenceOrSourceId},source_id.eq.${evidenceOrSourceId}`)
      .select('*, sources(source_url)')
      .maybeSingle();
    handleDbError(error, 'Failed to remove claim evidence link.');
    if (!data) return null;
    return {
      ...data,
      source_url: data.sources?.source_url || null,
    };
  },

  async updateClaimSource(claimId, evidenceOrSourceId, updates) {
    const supabase = requireSupabase();
    const { data: existingLink, error: findErr } = await supabase
      .from('claim_evidence')
      .select('*, sources(*)')
      .eq('claim_id', claimId)
      .or(`id.eq.${evidenceOrSourceId},source_id.eq.${evidenceOrSourceId}`)
      .maybeSingle();
    handleDbError(findErr, 'Failed to locate claim evidence record.');
    if (!existingLink) return null;

    const sourceFields = {};
    for (const key of [
      'source_url',
      'source_title',
      'publisher_name',
      'source_published_date',
      'quality_tier',
      'source_category',
      'is_primary_source',
      'is_independent',
      'has_conflict_of_interest',
      'rubric_score',
      'quality_notes',
    ]) {
      if (updates[key] !== undefined) sourceFields[key] = updates[key];
    }

    let updatedSource = existingLink.sources;
    if (Object.keys(sourceFields).length > 0) {
      const { data: srcData, error: srcErr } = await supabase
        .from('sources')
        .update(sourceFields)
        .eq('id', existingLink.source_id)
        .select('*')
        .single();
      handleDbError(srcErr, 'Failed to update source metadata.');
      updatedSource = srcData;
    }

    const evidenceFields = {};
    if (updates.stance !== undefined) evidenceFields.stance = updates.stance;
    if (updates.relevant_excerpt !== undefined) {
      evidenceFields.relevant_excerpt = updates.relevant_excerpt;
    }
    if (updates.quality_notes !== undefined) {
      evidenceFields.editor_notes = updates.quality_notes;
    }

    let updatedEvidence = existingLink;
    if (Object.keys(evidenceFields).length > 0) {
      const { data: evData, error: evErr } = await supabase
        .from('claim_evidence')
        .update(evidenceFields)
        .eq('id', existingLink.id)
        .select('*')
        .single();
      handleDbError(evErr, 'Failed to update claim evidence link.');
      updatedEvidence = evData;
    }

    return {
      ...updatedSource,
      id: updatedEvidence.id,
      evidence_id: updatedEvidence.id,
      source_id: updatedSource.id,
      claim_id: claimId,
      stance: updatedEvidence.stance,
      relevant_excerpt: updatedEvidence.relevant_excerpt,
      editor_notes: updatedEvidence.editor_notes,
    };
  },

  async recordVerificationHistory(historyPayload) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('verifications')
      .insert(historyPayload)
      .select('*')
      .single();
    handleDbError(error, 'Failed to preserve verification history.');
    return data;
  },

  async getVerificationsByArticleId(articleId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('verifications')
      .select('*')
      .eq('article_id', articleId)
      .order('created_at', { ascending: false });
    handleDbError(error, 'Failed to fetch verification history.');
    return data || [];
  },

  async getDateInconsistenciesByArticleId(articleId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('date_inconsistencies')
      .select('*')
      .eq('article_id', articleId);
    handleDbError(error, 'Failed to fetch date inconsistencies.');
    return data || [];
  },

  async getDateInconsistencyById(inconsistencyId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('date_inconsistencies')
      .select('*')
      .eq('id', inconsistencyId)
      .maybeSingle();
    handleDbError(error, 'Failed to fetch date inconsistency.');
    return data;
  },

  async updateDateInconsistency(inconsistencyId, updates) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('date_inconsistencies')
      .update(updates)
      .eq('id', inconsistencyId)
      .select('*')
      .maybeSingle();
    handleDbError(error, 'Failed to resolve date inconsistency.');
    return data;
  },

  async appendAuditLog(logPayload) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('activity_logs')
      .insert(logPayload)
      .select('*')
      .single();
    handleDbError(error, 'Failed to append activity log.');
    return data;
  },

  async getAuditLogsByArticleId(articleId) {
    const supabase = requireSupabase();
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .eq('article_id', articleId)
      .order('created_at', { ascending: false });
    handleDbError(error, 'Failed to fetch activity logs.');
    return data || [];
  },
  };
};
