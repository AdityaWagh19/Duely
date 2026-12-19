const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

function parseBool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
}

function parseOrigins(value) {
  return String(value || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isTest = nodeEnv === 'test';
const isProduction = nodeEnv === 'production';
const onVercel = Boolean(process.env.VERCEL);

const port = Number.parseInt(process.env.PORT || '5000', 10);

const env = {
  nodeEnv,
  isTest,
  isProduction,
  onVercel,
  port,
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || (isTest ? 'test-secret' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGIN),
  cronSchedule: process.env.CRON_SCHEDULE || '0 6 * * *',
  cronEnabled: parseBool(process.env.CRON_ENABLED, !isTest && !onVercel),
  cronSecret: process.env.CRON_SECRET || '',
  bcryptRounds: 10,
};

const EXAMPLE_SECRET = 'change-me-to-a-long-random-string';

/**
 * Validates configuration required for a running server or CLI script.
 * Throws a single descriptive error listing every problem.
 */
env.validate = function validate() {
  const problems = [];

  if (!env.mongodbUri || env.mongodbUri.includes('<user>')) {
    problems.push('MONGODB_URI must be set to a valid MongoDB connection string');
  }
  if (!env.jwtSecret) {
    problems.push('JWT_SECRET is required');
  } else if (env.isProduction && (env.jwtSecret.length < 16 || env.jwtSecret === EXAMPLE_SECRET)) {
    problems.push('JWT_SECRET must be at least 16 characters and must not be the example value in production');
  }
  if (!Number.isInteger(env.port) || env.port <= 0 || env.port > 65535) {
    problems.push('PORT must be an integer between 1 and 65535');
  }
  if (env.clientOrigins.length === 0) {
    problems.push('CLIENT_ORIGIN must contain at least one origin');
  }

  if (problems.length > 0) {
    const error = new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
    error.isConfigError = true;
    throw error;
  }
};

module.exports = env;
