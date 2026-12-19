const jwt = require('jsonwebtoken');
const MailConnection = require('../../models/MailConnection');
const { decryptSecret } = require('../../utils/secretBox');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const { app, request, registerUser, authHeader } = require('../helpers/api');

const API = '/api/v1';
const ENV_KEYS = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
  'TOKEN_ENCRYPTION_KEY',
];

function setOAuthEnv() {
  process.env.GOOGLE_CLIENT_ID = 'google-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'google-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/v1/connections/gmail/callback';
  delete process.env.TOKEN_ENCRYPTION_KEY;
}

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  };
}

function gmailMessage({ from, subject, body, date = '2026-12-12T08:00:00Z' }) {
  return {
    internalDate: String(Date.parse(date)),
    payload: {
      mimeType: 'multipart/alternative',
      headers: [
        { name: 'From', value: from },
        { name: 'Subject', value: subject },
        { name: 'Date', value: new Date(date).toUTCString() },
      ],
      parts: [
        {
          mimeType: 'text/plain',
          body: { data: Buffer.from(body, 'utf8').toString('base64url') },
        },
      ],
    },
  };
}

const FIGMA_MESSAGE = gmailMessage({
  from: 'Figma <billing@figma.com>',
  subject: 'Your Figma Professional receipt',
  body: [
    'Figma Professional plan',
    'Amount paid: $15.00',
    'Billing cycle: Monthly',
    'Next billing date: January 9, 2027',
  ].join('\n'),
});

const OPENAI_MESSAGE = gmailMessage({
  from: 'OpenAI <noreply@tm.openai.com>',
  subject: 'Your ChatGPT Plus receipt',
  body: [
    'ChatGPT Plus',
    'Amount charged: $20.00',
    'Billing cycle: Monthly',
    'Next billing date: January 12, 2027',
  ].join('\n'),
});

const MARKETING_MESSAGE = gmailMessage({
  from: 'Some Brand <news@example.com>',
  subject: 'A weekly newsletter',
  body: 'Here are this week’s stories. No billing information here.',
});

function defaultFetch(calls, overrides = {}) {
  return async (url, options = {}) => {
    calls.push({ url, options });
    if (overrides[url]) return overrides[url](url, options);

    if (url === 'https://oauth2.googleapis.com/token') {
      const params = new URLSearchParams(options.body);
      if (params.get('grant_type') === 'authorization_code') {
        return jsonResponse(200, {
          access_token: 'google-access',
          refresh_token: 'google-refresh-token',
          scope: 'openid email https://www.googleapis.com/auth/gmail.readonly',
        });
      }
      return jsonResponse(200, { access_token: 'google-refreshed-access' });
    }
    if (url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/profile')) {
      return jsonResponse(200, { emailAddress: 'reader@gmail.com' });
    }
    if (url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages?')) {
      const q = new URL(url).searchParams.get('q') || '';
      if (q.includes('openai.com')) return jsonResponse(200, { messages: [{ id: 'm3' }] });
      return jsonResponse(200, { messages: [{ id: 'm1' }, { id: 'm2' }] });
    }
    if (url.includes('/messages/m1?')) return jsonResponse(200, FIGMA_MESSAGE);
    if (url.includes('/messages/m2?')) return jsonResponse(200, MARKETING_MESSAGE);
    if (url.includes('/messages/m3?')) return jsonResponse(200, OPENAI_MESSAGE);
    if (url === 'https://oauth2.googleapis.com/revoke') return jsonResponse(200, {});
    return jsonResponse(404, { error: 'not_mocked' });
  };
}

let calls = [];
let fetchHandler;

beforeAll(() => {
  setOAuthEnv();
});
beforeAll(connectTestDb);
afterAll(async () => {
  for (const key of ENV_KEYS) delete process.env[key];
  await disconnectTestDb();
});
beforeEach(async () => {
  setOAuthEnv();
  await clearTestDb();
  calls = [];
  fetchHandler = defaultFetch(calls);
  jest.spyOn(global, 'fetch').mockImplementation((url, options) => fetchHandler(String(url), options));
});
afterEach(() => {
  jest.restoreAllMocks();
});

async function getState(token, provider) {
  const res = await request(app)
    .get(`${API}/connections/${provider}/connect`)
    .set(authHeader(token));
  expect(res.status).toBe(200);
  const parsed = new URL(res.body.data.url);
  const setCookieList = res.headers['set-cookie'] || [];
  const setCookie =
    setCookieList.find((value) => String(value).startsWith('duely_oauth_state=')) || '';
  const cookie = setCookie.split(';')[0];
  return {
    url: parsed,
    state: parsed.searchParams.get('state'),
    cookie,
    setCookie,
    body: res.body,
  };
}

async function connectGmail(token) {
  const { state, cookie } = await getState(token, 'gmail');
  const callback = await request(app)
    .get(`${API}/connections/gmail/callback`)
    .set('Cookie', cookie)
    .query({ code: 'auth-code-1', state });
  expect(callback.status).toBe(302);
  expect(callback.headers.location).toContain('status=connected');
}

describe('mailbox connectors', () => {
  test('reports configured providers and builds a signed Gmail authorization URL', async () => {
    const { token, user } = await registerUser();
    const status = await request(app).get(`${API}/connections`).set(authHeader(token));
    expect(status.status).toBe(200);
    expect(status.body.data.providers.gmail).toMatchObject({
      provider: 'gmail',
      label: 'Gmail',
      configured: true,
      connected: false,
    });
    expect(status.body.data.providers.outlook).toBeUndefined();

    const { url, state, setCookie, body } = await getState(token, 'gmail');
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.pathname).toBe('/o/oauth2/v2/auth');
    expect(url.searchParams.get('client_id')).toBe('google-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:5000/api/v1/connections/gmail/callback',
    );
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('scope')).toContain('gmail.readonly');
    expect(setCookie).toMatch(/duely_oauth_state=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Path=\/api\/v1\/connections/i);
    expect(body.data.state).toBeUndefined();

    const payload = jwt.verify(state, 'test-secret', { algorithms: ['HS256'] });
    expect(payload).toMatchObject({ sub: String(user.id), purpose: 'mailbox_oauth', provider: 'gmail' });
  });

  test('binds the OAuth callback to the browser that started the connect flow', async () => {
    const { token, user } = await registerUser();
    const { state, cookie } = await getState(token, 'gmail');

    const missing = await request(app)
      .get(`${API}/connections/gmail/callback`)
      .query({ code: 'auth-code-csrf', state });
    expect(missing.status).toBe(302);
    expect(new URL(missing.headers.location).searchParams.get('status')).toBe('error');
    expect(await MailConnection.countDocuments({})).toBe(0);

    const mismatched = await request(app)
      .get(`${API}/connections/gmail/callback`)
      .set('Cookie', 'duely_oauth_state=not-the-state')
      .query({ code: 'auth-code-csrf', state });
    expect(mismatched.status).toBe(302);
    expect(new URL(mismatched.headers.location).searchParams.get('status')).toBe('error');
    expect(await MailConnection.countDocuments({})).toBe(0);
    expect(calls.some((call) => call.url === 'https://oauth2.googleapis.com/token')).toBe(false);

    const matched = await request(app)
      .get(`${API}/connections/gmail/callback`)
      .set('Cookie', cookie)
      .query({ code: 'auth-code-ok', state });
    expect(matched.status).toBe(302);
    expect(new URL(matched.headers.location).searchParams.get('status')).toBe('connected');
    expect(await MailConnection.countDocuments({ userId: user.id, provider: 'gmail' })).toBe(1);
  });

  test('completes Gmail OAuth, encrypts the refresh token and scans receipts', async () => {
    const { token } = await registerUser();
    await connectGmail(token);

    const connection = await MailConnection.findOne({ provider: 'gmail' }).select('+refreshToken');
    expect(connection).toBeTruthy();
    expect(connection.email).toBe('reader@gmail.com');
    expect(connection.refreshToken).not.toContain('google-refresh-token');
    expect(decryptSecret(connection.refreshToken, 'test-secret')).toBe('google-refresh-token');

    const status = await request(app).get(`${API}/connections`).set(authHeader(token));
    expect(status.body.data.providers.gmail).toMatchObject({
      connected: true,
      email: 'reader@gmail.com',
      needsReconnect: false,
    });

    const scan = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(token))
      .send({});
    expect(scan.status).toBe(200);
    expect(scan.body.data).toMatchObject({ provider: 'gmail', scanned: 2, matched: 1 });
    expect(scan.body.data.candidates).toHaveLength(1);
    expect(scan.body.data.candidates[0]).toMatchObject({
      name: 'Figma Professional',
      vendor: 'Figma',
      category: 'Design',
      cost: 15,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-09',
      source: 'gmail',
      duplicateOf: null,
    });
    expect(scan.body.data.lastSyncedAt).toBeTruthy();

    const refreshCall = calls.find(
      (call) =>
        call.url === 'https://oauth2.googleapis.com/token' &&
        new URLSearchParams(call.options.body).get('grant_type') === 'refresh_token',
    );
    expect(refreshCall).toBeTruthy();
    expect(new URLSearchParams(refreshCall.options.body).get('refresh_token')).toBe('google-refresh-token');

    const listCall = calls.find((call) =>
      call.url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages?'),
    );
    expect(listCall.options.headers.Authorization).toBe('Bearer google-refreshed-access');
    expect(new URL(listCall.url).searchParams.get('q')).toContain('newer_than:18m');

    const updated = await MailConnection.findOne({ provider: 'gmail' });
    expect(updated.lastSyncedAt).toBeInstanceOf(Date);
  });

  test('targets a single service when scanning Gmail with serviceKey', async () => {
    const { token } = await registerUser();
    await connectGmail(token);
    calls.length = 0;

    const scan = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(token))
      .send({ serviceKey: 'openai' });
    expect(scan.status).toBe(200);
    expect(scan.body.data).toMatchObject({ scanned: 1, matched: 1 });
    expect(scan.body.data.candidates[0]).toMatchObject({
      name: 'ChatGPT Plus',
      vendor: 'OpenAI',
      cost: 20,
      nextRenewalDate: '2027-01-12',
      source: 'gmail',
    });

    const listCall = calls.find((call) =>
      call.url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages?'),
    );
    const query = new URL(listCall.url).searchParams.get('q');
    expect(query).toContain('from:(openai.com)');
    expect(query).toContain('"openai"');

    const bad = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(token))
      .send({ serviceKey: 'not-a-service' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('requires a connection before scanning and marks expired tokens for reconnect', async () => {
    const first = await registerUser();
    const notConnected = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(first.token))
      .send({});
    expect(notConnected.status).toBe(409);
    expect(notConnected.body.error.code).toBe('MAILBOX_NOT_CONNECTED');

    await connectGmail(first.token);
    fetchHandler = async (url, options) => {
      calls.push({ url, options });
      if (url === 'https://oauth2.googleapis.com/token') {
        return jsonResponse(400, { error: 'invalid_grant' });
      }
      return jsonResponse(404, {});
    };
    const expired = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(first.token))
      .send({});
    expect(expired.status).toBe(409);
    expect(expired.body.error.code).toBe('MAILBOX_RECONNECT_REQUIRED');

    const status = await request(app).get(`${API}/connections`).set(authHeader(first.token));
    expect(status.body.data.providers.gmail.needsReconnect).toBe(true);
  });

  test('encrypts the refresh token with a dedicated TOKEN_ENCRYPTION_KEY when set', async () => {
    process.env.TOKEN_ENCRYPTION_KEY = 'dedicated-encryption-key-for-tests';
    const { token } = await registerUser();
    await connectGmail(token);

    const connection = await MailConnection.findOne({ provider: 'gmail' }).select('+refreshToken');
    expect(decryptSecret(connection.refreshToken, process.env.TOKEN_ENCRYPTION_KEY)).toBe(
      'google-refresh-token',
    );
    expect(() => decryptSecret(connection.refreshToken, 'test-secret')).toThrow();
  });

  test('keeps the connection usable after a transient token endpoint failure', async () => {
    const { token } = await registerUser();
    await connectGmail(token);
    fetchHandler = async (url, options) => {
      calls.push({ url, options });
      if (url === 'https://oauth2.googleapis.com/token') {
        return jsonResponse(503, { error: 'temporarily_unavailable' });
      }
      return jsonResponse(404, {});
    };

    const scan = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(token))
      .send({});
    expect(scan.status).toBe(502);
    expect(scan.body.error.code).toBe('UPSTREAM_ERROR');

    const status = await request(app).get(`${API}/connections`).set(authHeader(token));
    expect(status.body.data.providers.gmail.needsReconnect).toBe(false);
  });

  test('disconnects Gmail, revokes the token and deletes the connection', async () => {
    const { token } = await registerUser();
    await connectGmail(token);
    const res = await request(app).delete(`${API}/connections/gmail`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ provider: 'gmail', disconnected: true });

    const revoke = calls.find((call) => call.url === 'https://oauth2.googleapis.com/revoke');
    expect(revoke).toBeTruthy();
    expect(new URLSearchParams(revoke.options.body).get('token')).toBe('google-refresh-token');
    expect(await MailConnection.countDocuments({})).toBe(0);

    const scan = await request(app)
      .post(`${API}/connections/gmail/scan`)
      .set(authHeader(token))
      .send({});
    expect(scan.status).toBe(409);
    expect(scan.body.error.code).toBe('MAILBOX_NOT_CONNECTED');
  });

  test('redirects callback errors safely and rejects unknown providers', async () => {
    const invalidState = await request(app)
      .get(`${API}/connections/gmail/callback`)
      .query({ code: 'x', state: 'not-a-real-state' });
    expect(invalidState.status).toBe(302);
    let location = new URL(invalidState.headers.location);
    expect(location.origin).toBe('http://localhost:5173');
    expect(location.pathname).toBe('/connections');
    expect(location.searchParams.get('status')).toBe('error');
    expect(location.searchParams.get('mailbox')).toBe('gmail');

    const denied = await request(app)
      .get(`${API}/connections/gmail/callback`)
      .query({ error: 'access_denied' });
    expect(denied.status).toBe(302);
    location = new URL(denied.headers.location);
    expect(location.searchParams.get('status')).toBe('error');
    expect(location.searchParams.get('reason')).toBe('denied');

    const unknownCallback = await request(app).get(`${API}/connections/bitbucket/callback`);
    expect(unknownCallback.status).toBe(404);

    const { token } = await registerUser();
    const unknownConnect = await request(app)
      .get(`${API}/connections/bitbucket/connect`)
      .set(authHeader(token));
    expect(unknownConnect.status).toBe(400);
  });
});
