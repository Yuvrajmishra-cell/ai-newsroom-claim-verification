import { Router } from 'express';
import { EDITOR_ROLES } from '../config/constants.js';
import { validateRequest } from '../middleware/validateRequest.js';
import {
  idParamSchema,
  resolveDateInconsistencyBodySchema,
} from '../utils/validationSchemas.js';

export const createDateInconsistencyRoutes = ({ dateInconsistencyController, auth }) => {
  const router = Router();

  router.use(auth.authenticate);

  router.patch(
    '/:id/resolve',
    auth.requireRoles(...EDITOR_ROLES),
    validateRequest({ params: idParamSchema, body: resolveDateInconsistencyBodySchema }),
    dateInconsistencyController.resolve
  );

  return router;
};
