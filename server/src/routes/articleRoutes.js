import { Router } from 'express';
import { ALL_ROLES, EDITOR_ROLES } from '../config/constants.js';
import { analyzeRateLimiter } from '../middleware/rateLimiter.js';
import { handleOptionalTxtUpload } from '../middleware/uploadMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  analyzeArticleBodySchema,
  articleDecisionBodySchema,
  articleListQuerySchema,
  claimsListQuerySchema,
  createArticleBodySchema,
  idParamSchema,
  updateArticleBodySchema,
} from '../utils/validationSchemas.js';

export const createArticleRoutes = ({
  articleController,
  claimController,
  reportController,
  dateInconsistencyController,
  auth,
}) => {
  const router = Router();

  router.use(auth.authenticate);

  router.post(
    '/',
    auth.requireRoles(...ALL_ROLES),
    handleOptionalTxtUpload,
    validateRequest({ body: createArticleBodySchema }),
    articleController.createArticle
  );

  router.post(
    '/upload-txt',
    auth.requireRoles(...ALL_ROLES),
    handleOptionalTxtUpload,
    validateRequest({ body: createArticleBodySchema }),
    articleController.createArticle
  );

  router.get(
    '/',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ query: articleListQuerySchema }),
    articleController.listArticles
  );

  router.get(
    '/:id',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema }),
    articleController.getArticleById
  );

  router.patch(
    '/:id',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema, body: updateArticleBodySchema }),
    articleController.updateArticle
  );

  router.delete(
    '/:id',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema }),
    articleController.deleteArticle
  );

  router.post(
    '/:id/analyze',
    auth.requireRoles(...ALL_ROLES),
    analyzeRateLimiter,
    validateRequest({ params: idParamSchema, body: analyzeArticleBodySchema }),
    articleController.analyzeArticle
  );

  router.get(
    '/:id/claims',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema, query: claimsListQuerySchema }),
    claimController.getArticleClaims
  );

  router.get(
    '/:id/date-inconsistencies',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema }),
    dateInconsistencyController.listByArticle
  );

  router.patch(
    '/:id/decision',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: idParamSchema, body: articleDecisionBodySchema }),
    articleController.decideArticle
  );

  router.post(
    '/:id/decision',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: idParamSchema, body: articleDecisionBodySchema }),
    articleController.decideArticle
  );

  router.get(
    '/:id/report',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema }),
    reportController.getArticleReport
  );

  return router;
};
