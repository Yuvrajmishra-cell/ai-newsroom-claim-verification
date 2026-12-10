/**
 * Standardized API success envelope matching docs/API_SPECIFICATIONS.md.
 */
export const sendSuccess = (res, data, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      timestamp: new Date().toISOString(),
    },
  });
};

/**
 * Standardized API error envelope matching docs/API_SPECIFICATIONS.md.
 */
export const sendError = (res, { statusCode = 500, code = 'INTERNAL_ERROR', message, details = null }) => {
  const errorPayload = {
    code,
    message,
  };

  if (details !== null) {
    errorPayload.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    error: errorPayload,
    meta: {
      timestamp: new Date().toISOString(),
    },
  });
};
