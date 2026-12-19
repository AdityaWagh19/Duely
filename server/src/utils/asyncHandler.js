/**
 * Wraps an async Express handler so rejected promises are forwarded to `next`,
 * where the central error handler produces a JSON error envelope.
 */
function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;
