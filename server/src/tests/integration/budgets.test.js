const Budget = require('../../models/Budget');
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

const budgetsUrl = (category) => `${API}/budgets/${encodeURIComponent(category)}`;

describe('budget endpoints', () => {
  it('require authentication', async () => {
    expect((await request(app).get(`${API}/budgets`)).status).toBe(401);
    expect((await request(app).put(`${API}/budgets/Cloud`).send({ monthlyLimit: 100 })).status).toBe(401);
    expect((await request(app).delete(`${API}/budgets/Cloud`)).status).toBe(401);
  });

  it('returns an empty list before any budgets are set', async () => {
    const { token } = await registerUser();
    const res = await request(app).get(`${API}/budgets`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: [] });
  });

  it('creates a budget with live status and orders budgets by canonical category', async () => {
    const { token } = await registerUser();

    for (const [category, monthlyLimit] of [
      ['Other', 500],
      ['Communication', 200],
      ['Cloud', 1000],
      ['Dev Tools', 300],
    ]) {
      const res = await request(app)
        .put(budgetsUrl(category))
        .set(authHeader(token))
        .send({ monthlyLimit });
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual({
        category,
        monthlyLimit,
        monthlySpend: 0,
        percentUsed: 0,
        status: 'ok',
      });
    }

    const list = await request(app).get(`${API}/budgets`).set(authHeader(token));
    expect(list.status).toBe(200);
    expect(list.body.data.map((budget) => budget.category)).toEqual([
      'Cloud',
      'Dev Tools',
      'Communication',
      'Other',
    ]);
  });

  it('computes live spend from active subscriptions only and rounds output', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'Cloud Active', category: 'Cloud', cost: 799 });
    await createSubscription(token, { name: 'Cloud Paused', category: 'Cloud', cost: 5000, status: 'paused' });
    await createSubscription(token, {
      name: 'Cloud Cancelled',
      category: 'Cloud',
      cost: 12000,
      billingCycle: 'yearly',
      status: 'cancelled',
    });
    await createSubscription(token, {
      name: 'Design Active',
      category: 'Design',
      cost: 2100.33,
      billingCycle: 'monthly',
    });

    await request(app).put(budgetsUrl('Cloud')).set(authHeader(token)).send({ monthlyLimit: 1000 });
    const design = await request(app)
      .put(budgetsUrl('Design'))
      .set(authHeader(token))
      .send({ monthlyLimit: 1500 });

    expect(design.status).toBe(200);
    expect(design.body.data).toEqual({
      category: 'Design',
      monthlyLimit: 1500,
      monthlySpend: 2100.33,
      percentUsed: 140.02,
      status: 'exceeded',
    });

    const list = await request(app).get(`${API}/budgets`).set(authHeader(token));
    expect(list.body.data).toEqual([
      {
        category: 'Cloud',
        monthlyLimit: 1000,
        monthlySpend: 799,
        percentUsed: 79.9,
        status: 'ok',
      },
      {
        category: 'Design',
        monthlyLimit: 1500,
        monthlySpend: 2100.33,
        percentUsed: 140.02,
        status: 'exceeded',
      },
    ]);
  });

  it('classifies 79.9 / 80 / 100 / above-100 percent correctly through the API', async () => {
    const { token } = await registerUser();
    const cases = [
      ['Cloud', 799, 1000, 79.9, 'ok'],
      ['Dev Tools', 800, 1000, 80, 'warning'],
      ['Design', 1000, 1000, 100, 'warning'],
      ['Communication', 1000.1, 1000, 100.01, 'exceeded'],
    ];

    for (const [category, cost] of cases) {
      await createSubscription(token, { name: `${category} Tool`, category, cost });
    }

    for (const [category, , limit, percentUsed, status] of cases) {
      const res = await request(app)
        .put(budgetsUrl(category))
        .set(authHeader(token))
        .send({ monthlyLimit: limit });
      expect(res.status).toBe(200);
      expect(res.body.data.percentUsed).toBe(percentUsed);
      expect(res.body.data.status).toBe(status);
    }
  });

  it('upserts an existing budget for the same category without creating a duplicate', async () => {
    const { token, user } = await registerUser();
    await createSubscription(token, { category: 'Cloud', cost: 800 });

    const first = await request(app)
      .put(budgetsUrl('Cloud'))
      .set(authHeader(token))
      .send({ monthlyLimit: 1000 });
    expect(first.body.data).toMatchObject({ monthlyLimit: 1000, percentUsed: 80, status: 'warning' });

    const second = await request(app)
      .put(budgetsUrl('Cloud'))
      .set(authHeader(token))
      .send({ monthlyLimit: 2000 });
    expect(second.status).toBe(200);
    expect(second.body.data).toEqual({
      category: 'Cloud',
      monthlyLimit: 2000,
      monthlySpend: 800,
      percentUsed: 40,
      status: 'ok',
    });

    expect(await Budget.countDocuments({ userId: user.id, category: 'Cloud' })).toBe(1);
    const list = await request(app).get(`${API}/budgets`).set(authHeader(token));
    expect(list.body.data).toHaveLength(1);
  });

  it('deletes a budget (204) and returns 404 when removing it again', async () => {
    const { token } = await registerUser();
    await request(app).put(budgetsUrl('Cloud')).set(authHeader(token)).send({ monthlyLimit: 1000 });

    const res = await request(app).delete(budgetsUrl('Cloud')).set(authHeader(token));
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    const again = await request(app).delete(budgetsUrl('Cloud')).set(authHeader(token));
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('NOT_FOUND');

    const list = await request(app).get(`${API}/budgets`).set(authHeader(token));
    expect(list.body.data).toEqual([]);
  });

  it('isolates budgets per user and allows the same category for different users', async () => {
    const userA = await registerUser();
    const userB = await registerUser();

    await request(app).put(budgetsUrl('Cloud')).set(authHeader(userA.token)).send({ monthlyLimit: 1000 });

    const listB = await request(app).get(`${API}/budgets`).set(authHeader(userB.token));
    expect(listB.body.data).toEqual([]);

    const deleteByB = await request(app).delete(budgetsUrl('Cloud')).set(authHeader(userB.token));
    expect(deleteByB.status).toBe(404);

    const listA = await request(app).get(`${API}/budgets`).set(authHeader(userA.token));
    expect(listA.body.data).toHaveLength(1);
    expect(listA.body.data[0].monthlyLimit).toBe(1000);

    const putByB = await request(app)
      .put(budgetsUrl('Cloud'))
      .set(authHeader(userB.token))
      .send({ monthlyLimit: 250 });
    expect(putByB.status).toBe(200);
    expect(putByB.body.data.category).toBe('Cloud');
    expect(putByB.body.data.monthlyLimit).toBe(250);

    const listAStill = await request(app).get(`${API}/budgets`).set(authHeader(userA.token));
    expect(listAStill.body.data[0].monthlyLimit).toBe(1000);
  });

  const invalidBodies = [
    ['missing monthlyLimit', {}],
    ['zero limit', { monthlyLimit: 0 }],
    ['negative limit', { monthlyLimit: -50 }],
    ['string limit', { monthlyLimit: '500' }],
    ['null limit', { monthlyLimit: null }],
    ['limit above max', { monthlyLimit: 1_000_000_001 }],
    ['unknown field', { monthlyLimit: 500, period: 'monthly' }],
  ];

  it.each(invalidBodies)('rejects %s on PUT with 400', async (_label, body) => {
    const { token } = await registerUser();
    const res = await request(app).put(budgetsUrl('Cloud')).set(authHeader(token)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unknown or mis-cased categories with 400', async () => {
    const { token } = await registerUser();

    for (const category of ['Travel', 'cloud', 'DevTools']) {
      const put = await request(app)
        .put(budgetsUrl(category))
        .set(authHeader(token))
        .send({ monthlyLimit: 100 });
      expect(put.status).toBe(400);
      expect(put.body.error.code).toBe('VALIDATION_ERROR');
      expect(put.body.error.details.some((detail) => detail.field === 'category')).toBe(true);

      const del = await request(app).delete(budgetsUrl(category)).set(authHeader(token));
      expect(del.status).toBe(400);
      expect(del.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});
