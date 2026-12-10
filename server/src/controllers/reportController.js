import { sendSuccess } from '../utils/apiResponse.js';

export const createReportController = ({ reportService }) => ({
  getArticleReport: async (req, res, next) => {
    try {
      const report = await reportService.buildVerificationDossier(req.params.id, req.user);
      return sendSuccess(res, report, 200);
    } catch (err) {
      return next(err);
    }
  },
});
