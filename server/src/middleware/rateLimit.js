const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');
const AppError = require('../utils/AppError');

/**
 * Limits authentication attempts per IP: 20 requests per 15 minutes.
 * Skipped in tests so test suites do not depend on call counts or timers.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.isTest,
  handler: (req, res, next) => {
    next(new AppError(429, 'RATE_LIMITED', 'Too many authentication attempts. Please try again later.'));
  },
});

module.exports = { authLimiter };
