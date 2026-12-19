const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../../config/env');
const User = require('../../models/User');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const { app, request, registerUser, uniqueEmail, authHeader } = require('../helpers/api');

const API = '/api/v1';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

describe('health', () => {
  it('GET /api/v1/health returns ok', async () => {
    const res = await request(app).get(`${API}/health`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: 'ok' } });
  });
});

describe('POST /auth/register', () => {
  it('creates an account and returns a token and safe user object', async () => {
    const payload = {
      name: 'Priya Sharma',
      email: 'priya@example.com',
      password: 'correct-horse-9',
    };
    const res = await request(app).post(`${API}/auth/register`).send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data.token).toBe('string');
    expect(res.body.data.user).toMatchObject({
      name: 'Priya Sharma',
      email: 'priya@example.com',
      currency: 'INR',
      alertDays: 7,
    });
    expect(res.body.data.user.id).toMatch(/^[a-f0-9]{24}$/);
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.user).not.toHaveProperty('_id');
    expect(res.body.data.user).not.toHaveProperty('__v');
    expect(JSON.stringify(res.body)).not.toContain('correct-horse-9');
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(typeof res.body.data.user.createdAt).toBe('string');
  });

  it('trims the name and lowercases the email', async () => {
    const res = await request(app).post(`${API}/auth/register`).send({
      name: '  Aditya Wagh  ',
      email: '  Aditya.Wagh@Example.COM ',
      password: 'password123',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.user.name).toBe('Aditya Wagh');
    expect(res.body.data.user.email).toBe('aditya.wagh@example.com');
  });

  it('stores a bcrypt hash, never the plaintext password', async () => {
    const { credentials } = await registerUser({ email: 'hash@example.com' });
    const doc = await User.findOne({ email: 'hash@example.com' }).select('+passwordHash');
    expect(doc.passwordHash).not.toBe(credentials.password);
    expect(doc.passwordHash.startsWith('$2')).toBe(true);
    expect(await bcrypt.compare(credentials.password, doc.passwordHash)).toBe(true);
  });

  it('rejects a duplicate email with 409', async () => {
    const { credentials } = await registerUser({ email: 'dupe@example.com' });
    const res = await request(app).post(`${API}/auth/register`).send({
      name: 'Someone Else',
      email: 'dupe@example.com',
      password: 'password123',
    });
    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(credentials.email).toBe('dupe@example.com');
  });

  it('treats emails case-insensitively for duplicates', async () => {
    await registerUser({ email: 'case@example.com' });
    const res = await request(app).post(`${API}/auth/register`).send({
      name: 'Case User',
      email: 'CASE@Example.com',
      password: 'password123',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  const invalidRegistrations = [
    ['short name', { name: 'A' }],
    ['long name', { name: 'x'.repeat(61) }],
    ['missing name', { name: undefined }],
    ['invalid email', { email: 'not-an-email' }],
    ['missing email', { email: undefined }],
    ['short password', { password: 'short' }],
    ['password over 72 chars', { password: 'x'.repeat(73) }],
    ['missing password', { password: undefined }],
  ];

  it.each(invalidRegistrations)('rejects %s with 400 VALIDATION_ERROR', async (_label, override) => {
    const payload = {
      name: 'Valid Name',
      email: uniqueEmail(),
      password: 'password123',
    };
    for (const [key, value] of Object.entries(override)) {
      if (value === undefined) delete payload[key];
      else payload[key] = value;
    }
    const res = await request(app).post(`${API}/auth/register`).send(payload);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
  });

  it('rejects unknown fields (strict schema)', async () => {
    const res = await request(app).post(`${API}/auth/register`).send({
      name: 'Strict User',
      email: uniqueEmail(),
      password: 'password123',
      currency: 'USD',
      role: 'admin',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /auth/login', () => {
  it('returns a token and user for valid credentials', async () => {
    const { credentials } = await registerUser({ email: 'login@example.com', password: 'password123' });
    const res = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: 'LOGIN@example.com', password: credentials.password });

    expect(res.status).toBe(200);
    expect(typeof res.body.data.token).toBe('string');
    expect(res.body.data.user.email).toBe('login@example.com');
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
  });

  it('returns the same 401 error for wrong password and unknown email', async () => {
    await registerUser({ email: 'known@example.com', password: 'password123' });

    const wrongPassword = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: 'known@example.com', password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: 'nobody@example.com', password: 'password123' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(unknownEmail.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassword.body.error.message).toBe('Invalid email or password');
    expect(unknownEmail.body.error.message).toBe('Invalid email or password');
  });

  it('rejects missing credentials with 400', async () => {
    const res = await request(app).post(`${API}/auth/login`).send({ email: 'a@b.co' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /auth/me and authentication middleware', () => {
  it('returns the current user for a valid token', async () => {
    const { token, user } = await registerUser({ name: 'Me User' });
    const res = await request(app).get(`${API}/auth/me`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual(user);
  });

  it('rejects missing, malformed and invalid tokens with 401', async () => {
    const cases = [
      {},
      { Authorization: 'Bearer' },
      { Authorization: 'Token abc.def.ghi' },
      authHeader('not-a-jwt'),
    ];
    for (const headers of cases) {
      const res = await request(app).get(`${API}/auth/me`).set(headers);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('rejects a token signed with a different secret', async () => {
    const { user } = await registerUser();
    const forged = jwt.sign({ sub: user.id }, 'some-other-secret', { expiresIn: '1h' });
    const res = await request(app).get(`${API}/auth/me`).set(authHeader(forged));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a token signed with a different algorithm even with the right secret', async () => {
    const { user } = await registerUser();
    const forged = jwt.sign({ sub: user.id }, env.jwtSecret, {
      algorithm: 'HS512',
      expiresIn: '1h',
    });
    const res = await request(app).get(`${API}/auth/me`).set(authHeader(forged));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an expired token with TOKEN_EXPIRED', async () => {
    const { user } = await registerUser();
    const expired = jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: -10 });
    const res = await request(app).get(`${API}/auth/me`).set(authHeader(expired));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('rejects a valid token whose account no longer exists', async () => {
    const ghostId = new mongoose.Types.ObjectId().toString();
    const token = jwt.sign({ sub: ghostId }, env.jwtSecret, { expiresIn: '1h' });
    const res = await request(app).get(`${API}/auth/me`).set(authHeader(token));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('PATCH /auth/me', () => {
  it('updates name, currency and alertDays and persists them', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .patch(`${API}/auth/me`)
      .set(authHeader(token))
      .send({ name: 'Updated Name', currency: 'USD', alertDays: 14 });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      name: 'Updated Name',
      currency: 'USD',
      alertDays: 14,
    });

    const me = await request(app).get(`${API}/auth/me`).set(authHeader(token));
    expect(me.body.data.user).toMatchObject({ name: 'Updated Name', currency: 'USD', alertDays: 14 });
  });

  const invalidUpdates = [
    ['empty body', {}, null],
    ['unknown field', { role: 'admin' }, null],
    ['invalid currency', { currency: 'GBP' }, 'currency'],
    ['alertDays below 1', { alertDays: 0 }, 'alertDays'],
    ['alertDays above 60', { alertDays: 61 }, 'alertDays'],
    ['non-integer alertDays', { alertDays: 7.5 }, 'alertDays'],
    ['string alertDays', { alertDays: '7' }, 'alertDays'],
    ['too short name', { name: 'A' }, 'name'],
  ];

  it.each(invalidUpdates)('rejects %s with 400', async (_label, body, field) => {
    const { token } = await registerUser();
    const res = await request(app).patch(`${API}/auth/me`).set(authHeader(token)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    if (field) {
      expect(res.body.error.details.some((detail) => detail.field === field)).toBe(true);
    }
  });

  it('requires authentication', async () => {
    const res = await request(app).patch(`${API}/auth/me`).send({ name: 'No Auth' });
    expect(res.status).toBe(401);
  });
});

describe('generic error handling', () => {
  it('returns a JSON 404 envelope for unknown routes', async () => {
    const res = await request(app).get(`${API}/does-not-exist`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Route not found' },
    });
  });

  it('returns 400 VALIDATION_ERROR for malformed JSON', async () => {
    const res = await request(app)
      .post(`${API}/auth/login`)
      .set('Content-Type', 'application/json')
      .send('{"email": "broken"');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects oversized JSON bodies with 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: 'a@b.co', password: 'x', padding: 'x'.repeat(120 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
