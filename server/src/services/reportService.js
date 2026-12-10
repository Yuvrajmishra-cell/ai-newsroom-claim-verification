import { AppError } from '../utils/appError.js';
import { assessSourceQuality } from '../utils/sourceRubric.js';
import { assertArticleReadAccess } from './articleService.js';

export const createReportService = ({ repository }) => ({
  async buildVerificationDossier(articleId, actor) {
    const article = await repository.getArticleById(articleId);
    if (!article) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }
    assertArticleReadAccess(article, actor);

    const [claims, dateInconsistencies] = await Promise.all([
      repository.getClaimsByArticleId(articleId),
      repository.getDateInconsistenciesByArticleId(articleId),
    ]);

    const profileIds = [
      article.submitted_by,
      article.decided_by,
      ...claims.map((c) => c.verified_by),
    ].filter(Boolean);

    const profiles =
      typeof repository.getProfilesByIds === 'function'
        ? await repository.getProfilesByIds(profileIds)
        : [];
    const profileMap = new Map(profiles.map((p) => [p.id, p]));

    const byStatus = {
      Pending: 0,
      Verified: 0,
      Unsupported: 0,
      Contradicted: 0,
      'Needs Further Review': 0,
      'Not Applicable': 0,
    };
    const byType = {
      verifiable_fact: 0,
      opinion: 0,
      quotation: 0,
    };

    let totalSourcesAttached = 0;

    const formattedClaims = claims.map((c) => {
      byStatus[c.verification_status] = (byStatus[c.verification_status] || 0) + 1;
      byType[c.claim_type] = (byType[c.claim_type] || 0) + 1;

      const rawSources = c.sources || c.claim_sources || [];
      totalSourcesAttached += rawSources.length;

      const enrichedSources = rawSources.map((src) => ({
        ...src,
        rubric_assessment: src.rubric_assessment || assessSourceQuality(src),
      }));

      const verifierProfile = c.verified_by ? profileMap.get(c.verified_by) : null;

      return {
        id: c.id,
        sequence_number: c.sequence_number,
        claim_text: c.claim_text,
        claim_type: c.claim_type,
        exact_quote: c.exact_quote,
        quote_speaker: c.quote_speaker,
        quote_integrity_ok: c.quote_integrity_ok,
        verification_status: c.verification_status,
        is_unsupported_flagged: ['Unsupported', 'Contradicted'].includes(
          c.verification_status
        ),
        missing_evidence: enrichedSources.length === 0 && c.claim_type !== 'opinion',
        verification_notes: c.verification_notes,
        verified_by: c.verified_by,
        verified_by_name: c.verified_by_name || verifierProfile?.full_name || null,
        verified_at: c.verified_at,
        dates: c.dates || c.extracted_dates || [],
        numbers: c.numbers || c.extracted_numbers || [],
        sources: enrichedSources,
      };
    });

    const decidedProfile = article.decided_by ? profileMap.get(article.decided_by) : null;
    const submitterProfile = article.submitted_by ? profileMap.get(article.submitted_by) : null;

    await repository.appendAuditLog({
      article_id: articleId,
      claim_id: null,
      actor_id: actor.id,
      action_type: 'pdf_report_exported',
      previous_value: null,
      new_value: article.article_status,
      notes: 'Verification dossier generated via GET /api/articles/:id/report.',
    });

    return {
      report_metadata: {
        platform: 'AI Newsroom – Intelligent News Content Verification Platform',
        generated_at: new Date().toISOString(),
        epistemic_disclaimer:
          'PRELIMINARY AI NOTICE: AI output is not evidence. AI analysis is preliminary and editor verification is required for every claim, source evaluation, and publication decision. Google Gemini assisted exclusively with claim extraction.',
      },
      article: {
        id: article.id,
        title: article.title,
        byline_author: article.byline_author || submitterProfile?.full_name || 'Unknown',
        section_beat: article.section_beat,
        submission_method: article.submission_method,
        original_filename: article.original_filename,
        submitted_at: article.created_at || null,
        analyzed_at: article.ai_extracted_at || null,
        ai_model_used: article.ai_model_used || null,
        target_publish_date: article.target_publish_date,
        word_count: article.word_count,
        raw_text: article.raw_text,
        article_status: article.article_status,
      },
      summary_metrics: {
        total_claims: formattedClaims.length,
        by_type: byType,
        by_status: byStatus,
        total_sources_attached: totalSourcesAttached,
        claims_missing_evidence: formattedClaims.filter((c) => c.missing_evidence).length,
        open_date_inconsistencies: (dateInconsistencies || []).filter(
          (d) => d.resolution_status !== 'dismissed_contextual'
        ).length,
      },
      claims: formattedClaims,
      date_inconsistencies: dateInconsistencies || [],
      editorial_decision: {
        status: article.article_status,
        decided_by: article.decided_by || null,
        decided_by_name:
          article.decided_by_name || decidedProfile?.full_name || null,
        decided_by_email: decidedProfile?.email || null,
        decided_by_role: decidedProfile?.role || null,
        decided_at: article.decided_at || null,
        decision_notes: article.decision_notes || null,
      },
    };
  },
});
