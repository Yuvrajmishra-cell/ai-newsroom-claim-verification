import { AppError } from '../utils/appError.js';

/**
 * Validates req.body, req.params, and/or req.query against Zod schemas.
 */
export const validateRequest = ({ body, params, query }) => {
  return (req, _res, next) => {
    const issues = [];

    if (params) {
      const parsed = params.safeParse(req.params);
      if (!parsed.success) {
        issues.push(...parsed.error.issues.map((i) => ({ target: 'params', ...i })));
      } else {
        req.params = parsed.data;
      }
    }

    if (query) {
      const parsed = query.safeParse(req.query);
      if (!parsed.success) {
        issues.push(...parsed.error.issues.map((i) => ({ target: 'query', ...i })));
      } else {
        req.validatedQuery = parsed.data;
      }
    }

    if (body) {
      const parsed = body.safeParse(req.body);
      if (!parsed.success) {
        issues.push(...parsed.error.issues.map((i) => ({ target: 'body', ...i })));
      } else {
        req.body = parsed.data;
      }
    }

    if (issues.length > 0) {
      return next(
        new AppError({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: issues[0].message || 'Request validation failed.',
          details: issues.map((i) => ({
            location: i.target,
            path: i.path.join('.'),
            message: i.message,
          })),
        })
      );
    }

    return next();
  };
};
