import { AppError } from '../utils/appError.js';
import {
  detectDeterministicDateInconsistencies,
  sanitizeExtractedClaims,
} from '../utils/deterministicValidators.js';
import { assertArticleReadAccess } from './articleService.js';
import { createGeminiService } from './geminiService.js';

export const createAnalysisService = ({
  repository,
  analyzeWithAi = (input) => createGeminiService().extractClaims(input),
}) => ({
  /**
   * Runs Gemini claim extraction + deterministic quote/date validators.
   * Always initializes every extracted claim to Pending and never approves articles.
   */
  async analyzeArticle(articleId, { replaceExisting = false, actor }) {
    const article = await repository.getArticleById(articleId);
    if (!article) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }
    assertArticleReadAccess(article, actor);

    const existingClaims = await repository.getClaimsByArticleId(articleId);
    if (existingClaims.length > 0 && !replaceExisting) {
      throw new AppError({
        statusCode: 409,
        code: 'CLAIMS_ALREADY_EXTRACTED',
        message:
          'Claims already exist for this article. Pass replace_existing=true to re-extract.',
      });
    }

    const aiResult = await analyzeWithAi({
      title: article.title,
      byline_author: article.byline_author,
      target_publish_date: article.target_publish_date,
      raw_text: article.raw_text,
    });

    const sanitizedClaims = sanitizeExtractedClaims(
      article.raw_text,
      aiResult?.claims || []
    );

    if (sanitizedClaims.length === 0) {
      throw new AppError({
        statusCode: 502,
        code: 'EMPTY_EXTRACTION_RESULT',
        message: 'AI extraction returned zero valid claims.',
      });
    }

    const deterministicFlags = detectDeterministicDateInconsistencies(
      article.raw_text,
      article.target_publish_date
    );
    const aiFlags = (aiResult?.article_level_date_flags || []).map((flag) => ({
      inconsistency_type: flag.inconsistency_type,
      severity: flag.severity || 'medium',
      description: flag.description,
      detection_source: 'ai_triage',
      resolution_status: 'open',
    }));

    const mergedInconsistencies = [...deterministicFlags, ...aiFlags];

    const saved = await repository.replaceArticleAnalysis(articleId, {
      claims: sanitizedClaims,
      dateInconsistencies: mergedInconsistencies,
      aiModelUsed: aiResult?.model || 'gemini-3.5-flash-lite',
      replaceExisting,
    });

    await repository.appendAuditLog({
      article_id: articleId,
      claim_id: null,
      actor_id: actor.id,
      action_type: 'ai_claims_extracted',
      previous_value: article.article_status,
      new_value: 'in_review',
      notes: `Extracted ${saved.claims.length} claims initialized as Pending (AI model: ${aiResult?.model || 'gemini-3.5-flash-lite'}).`,
    });

    return {
      article_id: articleId,
      article_title: aiResult?.article_title || article.title,
      article_status: 'in_review',
      ai_model_used: aiResult?.model || 'gemini-3.5-flash-lite',
      from_cache: Boolean(aiResult?.from_cache),
      claims_extracted: saved.claims.length,
      date_inconsistencies_flagged: saved.dateInconsistencies.length,
      claims: saved.claims,
      date_inconsistencies: saved.dateInconsistencies,
    };
  },
});
