const { ZodError } = require('zod');
const AppError = require('../utils/AppError');

function formatIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
  }));
}

/**
 * Validates and replaces req.params / req.query / req.body with the parsed,
 * stripped values. Unknown keys are rejected by the strict schemas.
 */
function validate(schemas = {}) {
  return function validateRequest(req, res, next) {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params);
      if (schemas.query) req.query = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body);
      return next();
    } catch (error) {
      if (error instanceof ZodError) {
        return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid input', formatIssues(error)));
      }
      return next(error);
    }
  };
}

module.exports = validate;
