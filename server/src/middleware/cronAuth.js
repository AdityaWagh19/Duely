const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

function sha256(value) {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function matchesSecret(provided, expected) {
  // Hashing both sides gives timingSafeEqual equal-length buffers without leaking length.
  return crypto.timingSafeEqual(sha256(provided), sha256(expected));
}

/**
 * Protects the external scheduler endpoint.
 * Returns 404 when CRON_SECRET is not configured (route appears not to exist),
 * and 401 for a missing or wrong secret (Authorization: Bearer or x-cron-secret).
 */
function cronAuth(req, res, next) {
  if (!env.cronSecret) {
    return next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  }

  const bearerMatch = /^Bearer\s+(.+)$/i.exec((req.get('authorization') || '').trim());
  const provided = (req.get('x-cron-secret') || (bearerMatch ? bearerMatch[1] : '')).trim();

  if (!provided || !matchesSecret(provided, env.cronSecret)) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Invalid cron secret'));
  }

  return next();
}

module.exports = cronAuth;
