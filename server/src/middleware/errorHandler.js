import multer from 'multer';
import { sendError } from '../utils/apiResponse.js';

/**
 * Handles unmatched API routes with a structured 404 JSON envelope.
 */
export const notFoundHandler = (req, res) => {
  return sendError(res, {
    statusCode: 404,
    code: 'ROUTE_NOT_FOUND',
    message: `Endpoint ${req.method} ${req.originalUrl} does not exist.`,
  });
};

/**
 * Centralized Express error handler covering Multer, AppError, and unexpected errors.
 * Never exposes stack traces or internal credentials.
 */
export const errorHandler = (err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded .txt file exceeds the 2 MB size limit.'
        : err.message;
    return sendError(res, {
      statusCode: 400,
      code: err.code || 'UPLOAD_ERROR',
      message,
    });
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || (statusCode === 403 ? 'FORBIDDEN' : 'INTERNAL_ERROR');

  return sendError(res, {
    statusCode,
    code,
    message:
      statusCode >= 500 && err.code === undefined
        ? 'An unexpected server error occurred.'
        : err.message || 'An unexpected server error occurred.',
    details: err.details ?? null,
  });
};
