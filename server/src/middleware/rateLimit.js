const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/**
 * Builds a rate limiter. Exported so tests can exercise the real middleware
 * with a small limit instead of waiting for production thresholds.
 * Defaults to being skipped in tests to keep suites independent of call counts.
 */
function createLimiter({ windowMs = FIFTEEN_MINUTES, limit, message, keyGenerator, skip } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: skip || (() => env.isTest),
    keyGenerator,
    handler: (req, res, next) => {
      next(new AppError(429, 'RATE_LIMITED', message));
    },
  });
}

/** Limits authentication attempts per IP: 20 requests per 15 minutes. */
const authLimiter = createLimiter({
  limit: 20,
  message: 'Too many authentication attempts. Please try again later.',
});

/**
 * Throttles authenticated API calls per user account rather than per IP, so
 * shared networks do not interfere with each other. Must run after `auth`.
 */
const userApiLimiter = createLimiter({
  limit: 300,
  message: 'Too many requests. Please slow down and try again shortly.',
  keyGenerator: (req) => String(req.user._id),
});

module.exports = { createLimiter, authLimiter, userApiLimiter };
