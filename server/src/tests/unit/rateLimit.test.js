const express = require('express');
const request = require('supertest');
const { createLimiter } = require('../../middleware/rateLimit');

/**
 * Builds a minimal app around the real limiter middleware.
 * `perUser` mirrors how the subscription router applies the limiter after auth.
 */
function makeApp({ limit = 2, skip, perUser = true } = {}) {
  const app = express();

  if (perUser) {
    app.use((req, res, next) => {
      req.user = { _id: req.get('x-user') || 'user-a' };
      next();
    });
  }

  const options = {
    windowMs: 60 * 1000,
    limit,
    message: 'Too many requests',
  };
  // Only override the middleware's default skip rule when a test asks to.
  if (skip !== undefined) options.skip = skip;
  if (perUser) options.keyGenerator = (req) => String(req.user._id);

  app.use(createLimiter(options));
  app.get('/ping', (req, res) => res.json({ ok: true }));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    res.status(err.statusCode || 500).json({ code: err.code, message: err.message });
  });

  return app;
}

describe('rate limiting middleware', () => {
  it('allows requests up to the limit, then returns 429 RATE_LIMITED', async () => {
    const app = makeApp({ limit: 2, skip: () => false });

    expect((await request(app).get('/ping')).status).toBe(200);
    expect((await request(app).get('/ping')).status).toBe(200);

    const blocked = await request(app).get('/ping');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      code: 'RATE_LIMITED',
      message: 'Too many requests',
    });
  });

  it('buckets authenticated requests per user, not per IP', async () => {
    const app = makeApp({ limit: 2, skip: () => false });

    for (let i = 0; i < 2; i += 1) {
      expect((await request(app).get('/ping').set('x-user', 'user-a')).status).toBe(200);
      expect((await request(app).get('/ping').set('x-user', 'user-b')).status).toBe(200);
    }

    expect((await request(app).get('/ping').set('x-user', 'user-a')).status).toBe(429);
    expect((await request(app).get('/ping').set('x-user', 'user-b')).status).toBe(429);
  });

  it('is skipped in the test environment by default', async () => {
    const app = makeApp({ limit: 1, perUser: false });

    for (let i = 0; i < 3; i += 1) {
      expect((await request(app).get('/ping')).status).toBe(200);
    }
  });
});
