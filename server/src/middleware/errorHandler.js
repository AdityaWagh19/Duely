const { ZodError } = require('zod');
const env = require('../config/env');

function sendError(res, statusCode, code, message, details) {
  const error = { code, message };
  if (Array.isArray(details) && details.length > 0) error.details = details;
  return res.status(statusCode).json({ success: false, error });
}

function zodDetails(error) {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
  }));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Expected, operational errors thrown by services/middleware.
  if (err && err.isOperational && Number.isInteger(err.statusCode)) {
    return sendError(res, err.statusCode, err.code || 'ERROR', err.message, err.details);
  }

  // Defensive: a raw ZodError should normally be converted by validate().
  if (err instanceof ZodError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid input', zodDetails(err));
  }

  // Mongoose schema validation.
  if (err && err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((item) => ({
      field: item.path || 'body',
      message: item.message,
    }));
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid input', details);
  }

  // Mongoose cast errors (invalid ObjectId, invalid date, bad number).
  if (err && (err.name === 'CastError' || err.name === 'StrictModeError')) {
    const field = (err.path || 'body').replace(/^\$/, '');
    return sendError(res, 400, 'VALIDATION_ERROR', 'Invalid input', [
      { field, message: `Invalid value for ${field}` },
    ]);
  }

  // MongoDB duplicate key.
  if (err && err.code === 11000) {
    const duplicateEmail = err.keyValue && Object.prototype.hasOwnProperty.call(err.keyValue, 'email');
    return sendError(
      res,
      409,
      'CONFLICT',
      duplicateEmail ? 'An account with this email already exists' : 'Resource already exists',
    );
  }

  // Request body parser errors (body-parser / Express).
  if (err && err.type === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Malformed JSON body');
  }

  // Multer upload errors.
  if (err && err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'CSV file must be 1 MB or smaller');
    }
    return sendError(res, 400, 'VALIDATION_ERROR', `File upload error: ${err.message}`);
  }

  // JWT errors that were not handled by the auth middleware.
  if (err && (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError' || err.name === 'NotBeforeError')) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Invalid authentication token');
  }

  if (!env.isTest) {
    console.error('[duely] Unhandled error:', err);
  }
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}

module.exports = errorHandler;
