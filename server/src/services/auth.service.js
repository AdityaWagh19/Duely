const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { serializeUser } = require('../utils/serialize');

// Used when the email is unknown so login timing does not reveal account existence.
const DUMMY_HASH = bcrypt.hashSync('duely-dummy-password', env.bcryptRounds);

function signToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn,
  });
}

async function register({ name, email, password }) {
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  let user;
  try {
    user = await User.create({ name, email, passwordHash });
  } catch (error) {
    if (error && error.code === 11000) {
      throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
    }
    throw error;
  }

  return { token: signToken(user._id), user: serializeUser(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const hash = user ? user.passwordHash : DUMMY_HASH;
  const matches = await bcrypt.compare(password, hash);

  if (!user || !matches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  return { token: signToken(user._id), user: serializeUser(user) };
}

async function updateProfile(user, updates) {
  const allowed = ['name', 'currency', 'alertDays'];
  for (const key of allowed) {
    if (updates[key] !== undefined) user[key] = updates[key];
  }
  await user.save();
  return serializeUser(user);
}

module.exports = { register, login, updateProfile, signToken };
