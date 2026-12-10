import { AppError } from '../utils/appError.js';
import { assertArticleReadAccess } from './articleService.js';

export const createDateInconsistencyService = ({ repository }) => ({
  async listByArticleId(articleId, actor) {
    const article = await repository.getArticleById(articleId);
    if (!article) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }
    assertArticleReadAccess(article, actor);
    return repository.getDateInconsistenciesByArticleId(articleId);
  },

  async resolveInconsistency(inconsistencyId, { resolution_status, resolution_notes }, actor) {
    const existing = await repository.getDateInconsistencyById(inconsistencyId);
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: 'DATE_INCONSISTENCY_NOT_FOUND',
        message: 'Date inconsistency flag not found.',
      });
    }

    const updated = await repository.updateDateInconsistency(inconsistencyId, {
      resolution_status,
      resolution_notes,
      resolved_by: resolution_status === 'open' ? null : actor.id,
      resolved_at: resolution_status === 'open' ? null : new Date().toISOString(),
    });

    await repository.appendAuditLog({
      article_id: existing.article_id,
      claim_id: existing.claim_id || null,
      actor_id: actor.id,
      action_type: 'date_inconsistency_resolved',
      previous_value: existing.resolution_status,
      new_value: resolution_status,
      notes: resolution_notes,
    });

    return updated;
  },
});
