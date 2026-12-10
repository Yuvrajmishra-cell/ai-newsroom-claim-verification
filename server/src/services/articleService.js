import { EDITOR_ROLES, ROLES, UPLOAD_LIMITS } from '../config/constants.js';
import { AppError } from '../utils/appError.js';
import { evaluateArticleApprovalGate } from './editorialGateService.js';

const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length;

export const assertArticleReadAccess = (article, actor) => {
  if (!actor) return;
  if (EDITOR_ROLES.includes(actor.role)) return;
  if (article.submitted_by === actor.id) return;
  throw new AppError({
    statusCode: 403,
    code: 'FORBIDDEN',
    message: "You do not have permission to access another user's article records.",
  });
};

export const createArticleService = ({ repository }) => ({
  async createArticle({ body, uploadedTxt, actor }) {
    const rawText = uploadedTxt ? uploadedTxt.text.trim() : (body.raw_text || '').trim();

    if (
      rawText.length < UPLOAD_LIMITS.MIN_ARTICLE_CHARS ||
      rawText.length > UPLOAD_LIMITS.MAX_ARTICLE_CHARS
    ) {
      throw new AppError({
        statusCode: 400,
        code: 'INVALID_ARTICLE_LENGTH',
        message: `Article text must be between ${UPLOAD_LIMITS.MIN_ARTICLE_CHARS} and ${UPLOAD_LIMITS.MAX_ARTICLE_CHARS} characters.`,
      });
    }

    const articlePayload = {
      submitted_by: actor.id,
      title: body.title,
      byline_author: body.byline_author || actor.full_name,
      section_beat: body.section_beat || 'General',
      submission_method: uploadedTxt ? 'txt_upload' : 'paste',
      original_filename: uploadedTxt ? uploadedTxt.original_filename : null,
      raw_text: rawText,
      word_count: countWords(rawText),
      target_publish_date:
        body.target_publish_date || new Date().toISOString().slice(0, 10),
      article_status: 'draft_submitted',
    };

    const created = await repository.createArticle(articlePayload);

    await repository.appendAuditLog({
      article_id: created.id,
      claim_id: null,
      actor_id: actor.id,
      action_type: 'article_submitted',
      previous_value: null,
      new_value: 'draft_submitted',
      notes: `Submitted via ${articlePayload.submission_method}.`,
    });

    return created;
  },

  async listArticles(query, actor) {
    const scopedQuery =
      actor && !EDITOR_ROLES.includes(actor.role)
        ? { ...query, submittedBy: actor.id }
        : query;
    return repository.listArticles(scopedQuery);
  },

  async getArticleById(articleId, actor) {
    const article = await repository.getArticleById(articleId);
    if (!article) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }
    assertArticleReadAccess(article, actor);

    const [claims, dateInconsistencies, auditLogs, verificationHistory] = await Promise.all([
      repository.getClaimsByArticleId(articleId),
      repository.getDateInconsistenciesByArticleId(articleId),
      repository.getAuditLogsByArticleId(articleId),
      typeof repository.getVerificationsByArticleId === 'function'
        ? repository.getVerificationsByArticleId(articleId)
        : Promise.resolve([]),
    ]);

    return {
      ...article,
      claims,
      date_inconsistencies: dateInconsistencies,
      activity_logs: auditLogs,
      editorial_audit_logs: auditLogs,
      verifications: verificationHistory,
    };
  },

  async updateArticle(articleId, updates, actor) {
    const existing = await repository.getArticleById(articleId);
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }

    if (
      existing.submitted_by !== actor.id &&
      ![ROLES.EDITOR, ROLES.SENIOR_EDITOR, ROLES.ADMINISTRATOR].includes(actor.role)
    ) {
      throw new AppError({
        statusCode: 403,
        code: 'FORBIDDEN',
        message: 'You do not have permission to edit this draft.',
      });
    }

    if (['approved', 'rejected'].includes(existing.article_status)) {
      throw new AppError({
        statusCode: 409,
        code: 'ARTICLE_FINALIZED',
        message: `Cannot edit an article after it has been ${existing.article_status}.`,
      });
    }

    const nextPayload = { ...updates };
    if (updates.raw_text) {
      nextPayload.word_count = countWords(updates.raw_text);
      nextPayload.article_status = 'draft_submitted';
    }

    return repository.updateArticle(articleId, nextPayload);
  },

  async deleteArticle(articleId, actor) {
    const existing = await repository.getArticleById(articleId);
    if (!existing) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }

    if (
      existing.submitted_by !== actor.id &&
      ![ROLES.SENIOR_EDITOR, ROLES.ADMINISTRATOR].includes(actor.role)
    ) {
      throw new AppError({
        statusCode: 403,
        code: 'FORBIDDEN',
        message: 'Only the submitter or a senior editor may delete this draft.',
      });
    }

    if (['approved', 'rejected'].includes(existing.article_status)) {
      throw new AppError({
        statusCode: 409,
        code: 'ARTICLE_FINALIZED',
        message: 'Finalized approved/rejected audit records cannot be deleted.',
      });
    }

    return repository.deleteArticle(articleId);
  },

  async decideArticle(articleId, { decision, decision_notes }, actor) {
    const article = await repository.getArticleById(articleId);
    if (!article) {
      throw new AppError({
        statusCode: 404,
        code: 'ARTICLE_NOT_FOUND',
        message: 'Article not found.',
      });
    }

    if (
      ['approved', 'rejected'].includes(article.article_status) &&
      ![ROLES.SENIOR_EDITOR, ROLES.ADMINISTRATOR].includes(actor.role)
    ) {
      throw new AppError({
        statusCode: 403,
        code: 'DECISION_LOCKED',
        message:
          'Finalized approved or rejected decisions can only be overridden by a Senior Editor or Administrator.',
      });
    }

    const [claims, dateInconsistencies] = await Promise.all([
      repository.getClaimsByArticleId(articleId),
      repository.getDateInconsistenciesByArticleId(articleId),
    ]);

    if (decision === 'approved') {
      evaluateArticleApprovalGate({ claims, dateInconsistencies });
    }

    const updated = await repository.updateArticle(articleId, {
      article_status: decision,
      decided_by: actor.id,
      decision_notes,
      decided_at: new Date().toISOString(),
    });

    const actionTypeMap = {
      approved: 'article_approved',
      rejected: 'article_rejected',
      revision_requested: 'article_revision_requested',
    };

    await repository.appendAuditLog({
      article_id: articleId,
      claim_id: null,
      actor_id: actor.id,
      action_type: actionTypeMap[decision],
      previous_value: article.article_status,
      new_value: decision,
      notes: decision_notes,
    });

    return updated;
  },
});
