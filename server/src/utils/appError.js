/**
 * Operational error carrying explicit HTTP status, machine code, and details.
 */
export class AppError extends Error {
  constructor({ statusCode = 500, code = 'INTERNAL_ERROR', message, details = null }) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
