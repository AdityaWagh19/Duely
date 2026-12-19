const request = require('supertest');
const handler = require('../../../../api/index.js');
const User = require('../../models/User');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

describe('Vercel serverless entry (api/index.js)', () => {
  it('forwards /api/v1 requests to the Express app with the original URL', async () => {
    const register = await request(handler).post('/api/v1/auth/register').send({
      name: 'Vercel User',
      email: 'vercel-entry@example.com',
      password: 'password123',
    });

    expect(register.status).toBe(201);
    expect(register.body.success).toBe(true);
    expect(register.body.data.user.email).toBe('vercel-entry@example.com');
    expect(typeof register.body.data.token).toBe('string');
    expect(await User.countDocuments({ email: 'vercel-entry@example.com' })).toBe(1);

    const authed = await request(handler)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${register.body.data.token}`);
    expect(authed.status).toBe(200);
    expect(authed.body.data.user.email).toBe('vercel-entry@example.com');

    const unknown = await request(handler).get('/api/v1/does-not-exist');
    expect(unknown.status).toBe(404);
    expect(unknown.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
  });
});
