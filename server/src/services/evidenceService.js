import { AppError } from '../utils/appError.js';
import { assessSourceQuality } from '../utils/sourceRubric.js';
import { assertArticleReadAccess } from './articleService.js';

export const createEvidenceService = ({ repository }) => ({
  async listSources(claimId, actor) {
    const claim = await repository.getClaimById(claimId);
    if (!claim) {
      throw new AppError({
        statusCode: 404,
        code: 'CLAIM_NOT_FOUND',
        message: 'Claim not found.',
      });
    }
    if (actor && claim.article_id) {
      const article = await repository.getArticleById(claim.article_id);
      if (article) assertArticleReadAccess(article, actor);
    }
    const sources = await repository.listClaimSources(claimId);
    return sources.map((src) => ({
      ...src,
      rubric_assessment: assessSourceQuality(src),
    }));
  },

  async addSource(claimId, sourcePayload, actor) {
    const claim = await repository.getClaimById(claimId);
    if (!claim) {
      throw new AppError({
        statusCode: 404,
        code: 'CLAIM_NOT_FOUND',
        message: 'Claim not found.',
      });
    }

    const assessment = assessSourceQuality(sourcePayload);

    const created = await repository.addClaimSource(claimId, {
      ...sourcePayload,
      rubric_score: assessment.computed_score,
      added_by: actor.id,
    });

    await repository.appendAuditLog({
      article_id: claim.article_id,
      claim_id: claimId,
      actor_id: actor.id,
      action_type: 'source_added',
      previous_value: null,
      new_value: sourcePayload.source_url,
      notes: `Attached Tier ${sourcePayload.quality_tier} source (${sourcePayload.publisher_name}) — ${assessment.assessment_label}.`,
    });

    return {
      ...created,
      rubric_assessment: assessment,
    };
  },

  async updateSource(claimId, sourceId, updates, actor) {
    const claim = await repository.getClaimById(claimId);
    if (!claim) {
      throw new AppError({
        statusCode: 404,
        code: 'CLAIM_NOT_FOUND',
        message: 'Claim not found.',
      });
    }

    const currentSources = await repository.listClaimSources(claimId);
    const existing = currentSources.find(
      (s) => s.id === sourceId || s.source_id === sourceId || s.evidence_id === sourceId
    );
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: 'SOURCE_NOT_FOUND',
        message: 'Source record not found for this claim.',
      });
    }

    const mergedForAssessment = { ...existing, ...updates };
    const assessment = assessSourceQuality(mergedForAssessment);

    const updated = await repository.updateClaimSource(claimId, sourceId, {
      ...updates,
      rubric_score: assessment.computed_score,
    });

    await repository.appendAuditLog({
      article_id: claim.article_id,
      claim_id: claimId,
      actor_id: actor.id,
      action_type: 'source_added',
      previous_value: existing.source_url,
      new_value: updated.source_url,
      notes: `Updated attached source (${updated.publisher_name}, Tier ${updated.quality_tier}).`,
    });

    return {
      ...updated,
      rubric_assessment: assessment,
    };
  },

  async removeSource(claimId, sourceId, actor) {
    const claim = await repository.getClaimById(claimId);
    if (!claim) {
      throw new AppError({
        statusCode: 404,
        code: 'CLAIM_NOT_FOUND',
        message: 'Claim not found.',
      });
    }

    const deleted = await repository.deleteClaimSource(claimId, sourceId);
    if (!deleted) {
      throw new AppError({
        statusCode: 404,
        code: 'SOURCE_NOT_FOUND',
        message: 'Source record not found for this claim.',
      });
    }

    await repository.appendAuditLog({
      article_id: claim.article_id,
      claim_id: claimId,
      actor_id: actor.id,
      action_type: 'source_removed',
      previous_value: deleted.source_url,
      new_value: null,
      notes: 'Editor removed attached source.',
    });

    return deleted;
  },
});
