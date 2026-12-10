import { sendSuccess } from '../utils/apiResponse.js';

export const createDateInconsistencyController = ({ dateInconsistencyService }) => ({
  listByArticle: async (req, res, next) => {
    try {
      const items = await dateInconsistencyService.listByArticleId(req.params.id, req.user);
      return sendSuccess(res, items, 200);
    } catch (err) {
      return next(err);
    }
  },

  resolve: async (req, res, next) => {
    try {
      const updated = await dateInconsistencyService.resolveInconsistency(
        req.params.id,
        req.body,
        req.user
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },
});
