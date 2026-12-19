// Runs in each test worker after the test framework is installed.
// MONGO_URL and NODE_ENV are provided by globalSetup.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

// Keep tests deterministic even when the developer's server/.env has live
// Gmail OAuth credentials configured. Empty strings also stop dotenv from
// filling these keys from server/.env when config/env is required.
for (const key of [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'TOKEN_ENCRYPTION_KEY',
]) {
  process.env[key] = '';
}
