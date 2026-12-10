import { Router } from 'express';
import { ALL_ROLES, EDITOR_ROLES } from '../config/constants.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  createClaimSourceBodySchema,
  idParamSchema,
  sourceParamsSchema,
  updateClaimBodySchema,
  updateClaimSourceBodySchema,
  verifyClaimBodySchema,
} from '../utils/validationSchemas.js';

export const createClaimRoutes = ({ claimController, evidenceController, auth }) => {
  const router = Router();

  router.use(auth.authenticate);

  router.patch(
    '/:id',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: idParamSchema, body: updateClaimBodySchema }),
    claimController.updateClaim
  );

  router.get(
    '/:id/sources',
    auth.requireRoles(...ALL_ROLES),
    validateRequest({ params: idParamSchema }),
    evidenceController.listSources
  );

  router.post(
    '/:id/sources',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: idParamSchema, body: createClaimSourceBodySchema }),
    evidenceController.addSource
  );

  router.patch(
    '/:id/sources/:sourceId',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: sourceParamsSchema, body: updateClaimSourceBodySchema }),
    evidenceController.updateSource
  );

  router.delete(
    '/:id/sources/:sourceId',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: sourceParamsSchema }),
    evidenceController.removeSource
  );

  router.patch(
    '/:id/verify',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: idParamSchema, body: verifyClaimBodySchema }),
    claimController.verifyClaim
  );

  return router;
};
