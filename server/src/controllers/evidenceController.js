import { sendSuccess } from '../utils/apiResponse.js';

export const createEvidenceController = ({ evidenceService }) => ({
  listSources: async (req, res, next) => {
    try {
      const sources = await evidenceService.listSources(req.params.id, req.user);
      return sendSuccess(res, sources, 200);
    } catch (err) {
      return next(err);
    }
  },

  addSource: async (req, res, next) => {
    try {
      const created = await evidenceService.addSource(req.params.id, req.body, req.user);
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  updateSource: async (req, res, next) => {
    try {
      const updated = await evidenceService.updateSource(
        req.params.id,
        req.params.sourceId,
        req.body,
        req.user
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  removeSource: async (req, res, next) => {
    try {
      const removed = await evidenceService.removeSource(
        req.params.id,
        req.params.sourceId,
        req.user
      );
      return sendSuccess(res, removed, 200);
    } catch (err) {
      return next(err);
    }
  },
});
