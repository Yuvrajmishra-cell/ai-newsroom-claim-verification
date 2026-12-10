import { getSystemHealth } from '../services/healthService.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/health
 */
export const getHealth = (req, res) => {
  const health = getSystemHealth();
  return sendSuccess(res, health, 200);
};
