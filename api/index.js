const env = require('../server/src/config/env');
const { connectDb } = require('../server/src/config/db');
const app = require('../server/src/app');

function sendServiceError(res, code, message) {
  res.statusCode = 500;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ success: false, error: { code, message } }));
}

/**
 * Vercel serverless entry point for the Duely API.
 *
 * vercel.json routes `/api/*` here; the original URL (e.g. /api/v1/subscriptions)
 * is passed through to the Express app, which handles /api/v1 routes unchanged.
 * connectDb caches its connection promise on globalThis so warm invocations
 * reuse the existing MongoDB connection.
 */
module.exports = async function handler(req, res) {
  if (!env.isTest) {
    try {
      env.validate();
    } catch (error) {
      console.error('[duely] Invalid environment configuration:', error.message);
      sendServiceError(res, 'INTERNAL_ERROR', 'Service configuration error');
      return;
    }
  }

  try {
    await connectDb(env.mongodbUri);
  } catch (error) {
    console.error('[duely] Database connection failed:', error.message);
    sendServiceError(res, 'INTERNAL_ERROR', 'Service temporarily unavailable');
    return;
  }

  return app(req, res);
};
