const Subscription = require('../../models/Subscription');
const discoveryService = require('../../services/discovery.service');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const {
  app,
  request,
  registerUser,
  authHeader,
  createSubscription,
} = require('../helpers/api');

const API = '/api/v1';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

const RECEIPT_TEXT = [
  'From: OpenAI <noreply@tm.openai.com>',
  'Subject: Your ChatGPT Plus receipt',
  'Thanks for subscribing to ChatGPT Plus.',
  'Plan: ChatGPT Plus (Monthly)',
  'Amount charged: $20.00',
  'Next billing date: January 12, 2027',
].join('\n');

const STATEMENT_CSV = [
  'HDFC Bank Account Statement',
  'Account Number,XXXX1234',
  '',
  'Date,Narration,Debit,Credit',
  '01/10/2026,UPI/111111111/NETFLIX/PAYMENT,649.00,',
  '01/11/2026,UPI/222222222/NETFLIX/PAYMENT,649.00,',
  '01/12/2026,UPI/333333333/NETFLIX/PAYMENT,649.00,',
  '05/09/2026,POS 4059 FIGMA*PROFESSIONAL,4230.00,',
  '05/12/2026,POS 4059 FIGMA*PROFESSIONAL,4230.00,',
  '28/11/2026,Salary Credit,,50000.00',
].join('\n');

describe('discovery and connector endpoints', () => {
  test('all connector and discovery routes require authentication', async () => {
    const requests = [
      request(app).get(`${API}/connections`),
      request(app).get(`${API}/connections/catalog`),
      request(app).get(`${API}/connections/gmail/connect`),
      request(app).post(`${API}/connections/gmail/scan`).send({}),
      request(app).delete(`${API}/connections/gmail`),
      request(app).post(`${API}/discover/receipts`).send({ text: RECEIPT_TEXT }),
      request(app)
        .post(`${API}/discover/statement`)
        .attach('file', Buffer.from(STATEMENT_CSV), { filename: 'statement.csv', contentType: 'text/csv' }),
    ];
    for (const pending of requests) {
      const res = await pending;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  test('reports mailbox configuration and exposes the service catalog', async () => {
    const { token } = await registerUser();

    const status = await request(app).get(`${API}/connections`).set(authHeader(token));
    expect(status.status).toBe(200);
    expect(status.body.data.providers.gmail).toMatchObject({
      configured: false,
      connected: false,
      email: null,
      needsReconnect: false,
    });
    expect(status.body.data.providers.outlook).toBeUndefined();

    const catalog = await request(app).get(`${API}/connections/catalog`).set(authHeader(token));
    expect(catalog.status).toBe(200);
    const keys = catalog.body.data.map((item) => item.key);
    expect(keys).toEqual(expect.arrayContaining(['openai', 'anthropic', 'figma', 'github', 'slack']));
    expect(catalog.body.data.find((item) => item.key === 'openai')).toMatchObject({
      name: 'ChatGPT',
      vendor: 'OpenAI',
    });
    expect(catalog.body.data[0]).not.toHaveProperty('matchers');
  });

  test('returns 503 MAILBOX_NOT_CONFIGURED when Gmail OAuth credentials are missing', async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
    const { token } = await registerUser();
    const res = await request(app)
      .get(`${API}/connections/gmail/connect`)
      .set(authHeader(token));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('MAILBOX_NOT_CONFIGURED');
    expect(res.body.error.message).toMatch(/Gmail/);
  });

  test('extracts a subscription from pasted receipt text', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: RECEIPT_TEXT });

    expect(res.status).toBe(200);
    expect(res.body.data.source).toBe('receipt');
    expect(res.body.data.candidates).toHaveLength(1);
    expect(res.body.data.candidates[0]).toMatchObject({
      name: 'ChatGPT Plus',
      vendor: 'OpenAI',
      category: 'Other',
      cost: 20,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-12',
      source: 'receipt',
      confidence: 'high',
      detectedCurrency: 'USD',
      duplicateOf: null,
    });
  });

  test('flags candidates that match an existing subscription name', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'ChatGPT', vendor: 'OpenAI', cost: 20, category: 'Other' });

    const res = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: RECEIPT_TEXT });
    expect(res.status).toBe(200);
    expect(res.body.data.candidates[0].duplicateOf).toBe('ChatGPT');
  });

  test('matches duplicate names in both directions while ignoring very short prefixes', async () => {
    const { token, user } = await registerUser();
    await createSubscription(token, { name: 'ChatGPT' });
    await createSubscription(token, { name: 'Figma Professional' });
    await createSubscription(token, { name: 'AWS' });
    await createSubscription(token, { name: 'Netflix' });

    const annotated = await discoveryService.annotateDuplicates(user.id, [
      { name: 'ChatGPT Plus' },
      { name: 'Figma' },
      { name: 'AWS' },
      { name: 'AWS Pro' },
      { name: 'Netflix Premium' },
      { name: 'Net' },
      { name: 'Slack' },
    ]);
    expect(annotated.map((item) => item.duplicateOf)).toEqual([
      'ChatGPT',
      'Figma Professional',
      'AWS',
      null,
      'Netflix',
      null,
      null,
    ]);
  });

  test('extracts candidates from uploaded .eml and .txt files and rejects other files', async () => {
    const { token } = await registerUser();
    const body = [
      'Plan: Claude Pro',
      'Amount charged: $20.00',
      'Billing cycle: Monthly',
      'Next billing date: February 8, 2027',
    ].join('\n');
    const eml = [
      'From: Anthropic <billing@anthropic.com>',
      'Subject: Your Claude Pro receipt',
      'Date: Tue, 08 Dec 2026 08:00:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="utf-8"',
      '',
      body,
    ].join('\r\n');

    const emlRes = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .attach('file', Buffer.from(eml, 'utf8'), {
        filename: 'anthropic-receipt.eml',
        contentType: 'message/rfc822',
      });
    expect(emlRes.status).toBe(200);
    expect(emlRes.body.data.candidates[0]).toMatchObject({
      name: 'Claude Pro',
      vendor: 'Anthropic',
      cost: 20,
      nextRenewalDate: '2027-02-08',
    });

    const txtRes = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .attach('file', Buffer.from(RECEIPT_TEXT, 'utf8'), {
        filename: 'receipt.txt',
        contentType: 'text/plain',
      });
    expect(txtRes.status).toBe(200);
    expect(txtRes.body.data.candidates[0].name).toBe('ChatGPT Plus');

    const badFile = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .attach('file', Buffer.from('%PDF-1.4'), { filename: 'invoice.pdf', contentType: 'application/pdf' });
    expect(badFile.status).toBe(400);
    expect(badFile.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('handles empty, missing, oversized and non-receipt text inputs', async () => {
    const { token } = await registerUser();

    const missing = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({});
    expect(missing.status).toBe(400);

    const short = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: 'hi' });
    expect(short.status).toBe(400);

    const elevenChars = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: '12345678901' });
    expect(elevenChars.status).toBe(400);

    const twelveChars = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: '123456789012' });
    expect(twelveChars.status).toBe(200);
    expect(twelveChars.body.data.candidates).toEqual([]);

    const tooLong = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: 'a'.repeat(20001) });
    expect(tooLong.status).toBe(400);

    const notReceipt = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: 'Thanks for joining our webinar. See you next week!' });
    expect(notReceipt.status).toBe(200);
    expect(notReceipt.body.data.candidates).toEqual([]);

    const oversized = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .attach('file', Buffer.alloc(1024 * 1024 + 10, 'a'), {
        filename: 'big.txt',
        contentType: 'text/plain',
      });
    expect(oversized.status).toBe(413);
    expect(oversized.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  test('scans a bank statement CSV and returns recurring charges', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post(`${API}/discover/statement`)
      .set(authHeader(token))
      .field('dateFormat', 'dmy')
      .attach('file', Buffer.from(STATEMENT_CSV, 'utf8'), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.transactionsScanned).toBe(5);
    const names = res.body.data.candidates.map((item) => item.name).sort();
    expect(names).toEqual(['Figma', 'Netflix']);
    expect(res.body.data.candidates[0]).not.toHaveProperty('_matchKey');
    const netflix = res.body.data.candidates.find((item) => item.name === 'Netflix');
    expect(netflix).toMatchObject({
      cost: 649,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-01',
      source: 'statement',
    });
  });

  test('annotates statement duplicates against the user subscriptions only', async () => {
    const first = await registerUser();
    const second = await registerUser();
    await createSubscription(first.token, { name: 'Netflix', vendor: 'Netflix', cost: 649 });

    const upload = (token) =>
      request(app)
        .post(`${API}/discover/statement`)
        .set(authHeader(token))
        .attach('file', Buffer.from(STATEMENT_CSV, 'utf8'), {
          filename: 'statement.csv',
          contentType: 'text/csv',
        });

    const firstRes = await upload(first.token);
    expect(firstRes.body.data.candidates.find((item) => item.name === 'Netflix').duplicateOf).toBe(
      'Netflix',
    );

    const secondRes = await upload(second.token);
    expect(
      secondRes.body.data.candidates.find((item) => item.name === 'Netflix').duplicateOf,
    ).toBeNull();
  });

  test('validates statement uploads and reports helpful errors', async () => {
    const { token } = await registerUser();

    const missing = await request(app)
      .post(`${API}/discover/statement`)
      .set(authHeader(token))
      .field('dateFormat', 'auto');
    expect(missing.status).toBe(400);

    const badFormat = await request(app)
      .post(`${API}/discover/statement`)
      .set(authHeader(token))
      .field('dateFormat', 'ymd')
      .attach('file', Buffer.from(STATEMENT_CSV, 'utf8'), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      });
    expect(badFormat.status).toBe(400);
    expect(badFormat.body.error.message).toMatch(/Date format/);

    const badExt = await request(app)
      .post(`${API}/discover/statement`)
      .set(authHeader(token))
      .attach('file', Buffer.from(STATEMENT_CSV, 'utf8'), {
        filename: 'statement.xlsx',
        contentType: 'application/vnd.ms-excel',
      });
    expect(badExt.status).toBe(400);

    const noHeader = await request(app)
      .post(`${API}/discover/statement`)
      .set(authHeader(token))
      .attach('file', Buffer.from('hello,world\n1,2\n', 'utf8'), {
        filename: 'statement.csv',
        contentType: 'text/csv',
      });
    expect(noHeader.status).toBe(400);
    expect(noHeader.body.error.message).toMatch(/Could not find date/);
  });

  test('discovered candidates can be saved through the subscriptions API', async () => {
    const { token } = await registerUser();
    const scan = await request(app)
      .post(`${API}/discover/receipts`)
      .set(authHeader(token))
      .send({ text: RECEIPT_TEXT });
    const { duplicateOf, ...candidate } = scan.body.data.candidates[0];
    void duplicateOf;

    const created = await request(app)
      .post(`${API}/subscriptions`)
      .set(authHeader(token))
      .send({
        name: candidate.name,
        vendor: candidate.vendor,
        category: candidate.category,
        cost: candidate.cost,
        billingCycle: candidate.billingCycle,
        nextRenewalDate: candidate.nextRenewalDate,
        seats: candidate.seats,
        autoRenew: candidate.autoRenew,
        status: candidate.status,
      });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'ChatGPT Plus',
      monthlyCost: 20,
      nextRenewalDate: '2027-01-12',
    });
    expect(await Subscription.countDocuments({ name: 'ChatGPT Plus' })).toBe(1);
  });
});
