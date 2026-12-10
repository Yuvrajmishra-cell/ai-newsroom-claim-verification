import { sendSuccess } from '../utils/apiResponse.js';

export const createArticleController = ({ articleService, analysisService }) => ({
  createArticle: async (req, res, next) => {
    try {
      const created = await articleService.createArticle({
        body: req.body,
        uploadedTxt: req.uploadedTxt || null,
        actor: req.user,
      });
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  listArticles: async (req, res, next) => {
    try {
      const result = await articleService.listArticles(req.validatedQuery || {}, req.user);
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  getArticleById: async (req, res, next) => {
    try {
      const article = await articleService.getArticleById(req.params.id, req.user);
      return sendSuccess(res, article, 200);
    } catch (err) {
      return next(err);
    }
  },

  updateArticle: async (req, res, next) => {
    try {
      const updated = await articleService.updateArticle(req.params.id, req.body, req.user);
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  deleteArticle: async (req, res, next) => {
    try {
      const deleted = await articleService.deleteArticle(req.params.id, req.user);
      return sendSuccess(res, deleted, 200);
    } catch (err) {
      return next(err);
    }
  },

  analyzeArticle: async (req, res, next) => {
    try {
      const result = await analysisService.analyzeArticle(req.params.id, {
        replaceExisting: Boolean(req.body?.replace_existing),
        actor: req.user,
      });
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  decideArticle: async (req, res, next) => {
    try {
      const updated = await articleService.decideArticle(req.params.id, req.body, req.user);
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },
});
