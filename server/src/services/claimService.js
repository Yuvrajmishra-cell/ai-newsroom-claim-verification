import { AppError } from '../utils/appError.js';
import { assertArticleReadAccess } from './articleService.js';
import { validateManualClaimVerification } from './editorialGateService.js';

export const createClaimService = ({ repository }) => ({
  async getArticleClaims(articleId, filters, actor) {
    const article = await repository.getArticleById(articleId);
    if (!article) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }
    assertArticleReadAccess(article, actor);

    return repository.getClaimsByArticleId(articleId, filters);
  },

  async updateClaim(claimId, updates, actor) {
    const existing = await repository.getClaimById(claimId);
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: 'CLAIM_NOT_FOUND',
        message: 'Claim not found.',
      });
    }

    const nextFields = {};
    if (updates.claim_type !== undefined) nextFields.claim_type = updates.claim_type;
    if (updates.quote_speaker !== undefined) nextFields.quote_speaker = updates.quote_speaker;

    const updated = await repository.updateClaim(claimId, nextFields);

    if (updates.claim_type && updates.claim_type !== existing.claim_type) {
      await repository.appendAuditLog({
        article_id: existing.article_id,
        claim_id: claimId,
        actor_id: actor.id,
        action_type: 'claim_reclassified',
        previous_value: existing.claim_type,
        new_value: updates.claim_type,
        notes: updates.reason || 'Manual claim reclassification.',
      });
    }

    return updated;
  },

  async verifyClaim(claimId, { verification_status, verification_notes }, actor) {
    const existing = await repository.getClaimById(claimId);
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: 'CLAIM_NOT_FOUND',
        message: 'Claim not found.',
      });
    }

    validateManualClaimVerification({
      claim: existing,
      verificationStatus: verification_status,
      verificationNotes: verification_notes,
    });

    const updated = await repository.updateClaim(claimId, {
      verification_status,
      verification_notes: verification_notes || null,
      verified_by: verification_status === 'Pending' ? null : actor.id,
      verified_at: verification_status === 'Pending' ? null : new Date().toISOString(),
    });

    if (typeof repository.recordVerificationHistory === 'function') {
      await repository.recordVerificationHistory({
        claim_id: claimId,
        article_id: existing.article_id,
        verified_by: actor.id,
        previous_status: existing.verification_status,
        new_status: verification_status,
        verification_notes: verification_notes || null,
        evidence_snapshot: (existing.sources || []).map((s) => ({
          source_url: s.source_url,
          quality_tier: s.quality_tier,
          stance: s.stance,
        })),
      });
    }

    await repository.appendAuditLog({
      article_id: existing.article_id,
      claim_id: claimId,
      actor_id: actor.id,
      action_type: 'claim_status_changed',
      previous_value: existing.verification_status,
      new_value: verification_status,
      notes: verification_notes || null,
    });

    return {
      ...updated,
      is_unsupported_flagged: ['Unsupported', 'Contradicted'].includes(verification_status),
    };
  },
});
