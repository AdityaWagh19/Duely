const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../models/User');

/**
 * Verifies the Bearer JWT, loads the current user and attaches it as req.user.
 * Missing, invalid, expired tokens and deleted accounts produce 401 envelopes.
 */
const auth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Session expired. Please sign in again.');
    }
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
  }

  const userId = payload && payload.sub;
  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists');
  }

  req.user = user;
  return next();
});

module.exports = auth;
