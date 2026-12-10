import { Router } from 'express';
import healthRoutes from './healthRoutes.js';
import { createArticleRoutes } from './articleRoutes.js';
import { createClaimRoutes } from './claimRoutes.js';
import { createDateInconsistencyRoutes } from './dateInconsistencyRoutes.js';
import { createAuthMiddleware } from '../middleware/authMiddleware.js';
import { createSupabaseRepository } from '../services/persistenceGateway.js';
import { createArticleService } from '../services/articleService.js';
import { createAnalysisService } from '../services/analysisService.js';
import { createClaimService } from '../services/claimService.js';
import { createEvidenceService } from '../services/evidenceService.js';
import { createReportService } from '../services/reportService.js';
import { createDateInconsistencyService } from '../services/dateInconsistencyService.js';
import { createArticleController } from '../controllers/articleController.js';
import { createClaimController } from '../controllers/claimController.js';
import { createEvidenceController } from '../controllers/evidenceController.js';
import { createReportController } from '../controllers/reportController.js';
import { createDateInconsistencyController } from '../controllers/dateInconsistencyController.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const createApiRouter = ({
  repository = createSupabaseRepository(),
  verifyToken,
  analyzeWithAi,
} = {}) => {
  const router = Router();
  const auth = createAuthMiddleware(verifyToken);

  const articleService = createArticleService({ repository });
  const analysisService = createAnalysisService({ repository, analyzeWithAi });
  const claimService = createClaimService({ repository });
  const evidenceService = createEvidenceService({ repository });
  const reportService = createReportService({ repository });
  const dateInconsistencyService = createDateInconsistencyService({ repository });

  const articleController = createArticleController({ articleService, analysisService });
  const claimController = createClaimController({ claimService });
  const evidenceController = createEvidenceController({ evidenceService });
  const reportController = createReportController({ reportService });
  const dateInconsistencyController = createDateInconsistencyController({
    dateInconsistencyService,
  });

  router.use('/health', healthRoutes);
  router.get('/me', auth.authenticate, (req, res) => sendSuccess(res, req.user, 200));
  router.use(
    '/articles',
    createArticleRoutes({
      articleController,
      claimController,
      reportController,
      dateInconsistencyController,
      auth,
    })
  );
  router.use(
    '/claims',
    createClaimRoutes({ claimController, evidenceController, auth })
  );
  router.use(
    '/date-inconsistencies',
    createDateInconsistencyRoutes({ dateInconsistencyController, auth })
  );

  return router;
};
