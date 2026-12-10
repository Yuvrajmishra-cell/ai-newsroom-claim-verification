import { sendSuccess } from '../utils/apiResponse.js';

export const createClaimController = ({ claimService }) => ({
  getArticleClaims: async (req, res, next) => {
    try {
      const claims = await claimService.getArticleClaims(
        req.params.id,
        req.validatedQuery || {},
        req.user
      );
      return sendSuccess(res, claims, 200);
    } catch (err) {
      return next(err);
    }
  },

  updateClaim: async (req, res, next) => {
    try {
      const updated = await claimService.updateClaim(req.params.id, req.body, req.user);
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  verifyClaim: async (req, res, next) => {
    try {
      const updated = await claimService.verifyClaim(req.params.id, req.body, req.user);
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },
});
