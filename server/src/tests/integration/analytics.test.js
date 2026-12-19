const mongoose = require('mongoose');
const Subscription = require('../../models/Subscription');
const Notification = require('../../models/Notification');
const analyticsService = require('../../services/analytics.service');
const { parseDateOnly, startOfUTCDay } = require('../../utils/dates');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const {
  app,
  request,
  registerUser,
  authHeader,
  createSubscription,
  futureDate,
} = require('../helpers/api');

const API = '/api/v1';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

describe('analytics endpoints', () => {
  it('require authentication', async () => {
    for (const path of ['summary', 'by-category', 'upcoming']) {
      const res = await request(app).get(`${API}/analytics/${path}`);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('returns zeros and empty arrays for an account with no subscriptions', async () => {
    const { token } = await registerUser();

    const summary = await request(app).get(`${API}/analytics/summary`).set(authHeader(token));
    expect(summary.status).toBe(200);
    expect(summary.body.data).toEqual({ monthlyTotal: 0, yearlyProjection: 0, activeCount: 0 });

    const byCategory = await request(app)
      .get(`${API}/analytics/by-category`)
      .set(authHeader(token));
    expect(byCategory.status).toBe(200);
    expect(byCategory.body.data).toEqual([]);

    const upcoming = await request(app).get(`${API}/analytics/upcoming`).set(authHeader(token));
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.data).toEqual([]);
  });

  it('summarizes active spend across mixed billing cycles and excludes inactive subscriptions', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'Monthly', cost: 1200, billingCycle: 'monthly' });
    await createSubscription(token, { name: 'Quarterly', cost: 300, billingCycle: 'quarterly' });
    await createSubscription(token, { name: 'Yearly', cost: 1200, billingCycle: 'yearly' });
    await createSubscription(token, {
      name: 'Paused',
      cost: 999,
      billingCycle: 'monthly',
      status: 'paused',
    });
    await createSubscription(token, {
      name: 'Cancelled',
      cost: 1200,
      billingCycle: 'yearly',
      status: 'cancelled',
    });

    const res = await request(app).get(`${API}/analytics/summary`).set(authHeader(token));
    expect(res.status).toBe(200);
    // 1200 + 300/3 + 1200/12 = 1400; yearly projection = 1400 * 12.
    expect(res.body).toEqual({
      success: true,
      data: { monthlyTotal: 1400, yearlyProjection: 16800, activeCount: 3 },
    });
  });

  it('rounds monthly total and yearly projection only at output', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'M', cost: 100, billingCycle: 'monthly' });
    await createSubscription(token, { name: 'Q', cost: 100, billingCycle: 'quarterly' });
    await createSubscription(token, { name: 'Y', cost: 100, billingCycle: 'yearly' });

    const res = await request(app).get(`${API}/analytics/summary`).set(authHeader(token));
    expect(res.status).toBe(200);
    // 100 + 33.3333... + 8.3333... = 141.6666... -> 141.67; raw * 12 = 1700.0000... -> 1700.
    expect(res.body.data).toEqual({ monthlyTotal: 141.67, yearlyProjection: 1700, activeCount: 3 });
  });

  it('returns category spend ordered by raw monthly spend descending with rounded output', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'Cloud One', category: 'Cloud', cost: 100 });
    await createSubscription(token, { name: 'Design One', category: 'Design', cost: 600, billingCycle: 'quarterly' });
    await createSubscription(token, { name: 'Dev Yearly', category: 'Dev Tools', cost: 1200, billingCycle: 'yearly' });
    await createSubscription(token, { name: 'Chat Monthly', category: 'Communication', cost: 50 });
    await createSubscription(token, { name: 'Chat Yearly', category: 'Communication', cost: 600, billingCycle: 'yearly' });
    await createSubscription(token, { name: 'Analytics Yearly', category: 'Analytics', cost: 1000, billingCycle: 'yearly' });
    await createSubscription(token, {
      name: 'Paused Cloud',
      category: 'Cloud',
      cost: 5000,
      status: 'paused',
    });

    const res = await request(app).get(`${API}/analytics/by-category`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      { category: 'Design', monthlySpend: 200, count: 1 },
      // 100 each, ties broken by canonical category order.
      { category: 'Cloud', monthlySpend: 100, count: 1 },
      { category: 'Dev Tools', monthlySpend: 100, count: 1 },
      { category: 'Communication', monthlySpend: 100, count: 2 },
      { category: 'Analytics', monthlySpend: 83.33, count: 1 },
    ]);
  });

  it('lists upcoming renewals inclusively and excludes paused or out-of-window items', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'Today', nextRenewalDate: futureDate(0) });
    await createSubscription(token, { name: 'Tomorrow', nextRenewalDate: futureDate(1) });
    await createSubscription(token, { name: 'Paused Soon', nextRenewalDate: futureDate(2), status: 'paused' });
    await createSubscription(token, { name: 'Day 30', nextRenewalDate: futureDate(30) });
    await createSubscription(token, { name: 'Day 31', nextRenewalDate: futureDate(31) });
    await createSubscription(token, { name: 'Cancelled Soon', nextRenewalDate: futureDate(3), status: 'cancelled' });

    const defaultRes = await request(app).get(`${API}/analytics/upcoming`).set(authHeader(token));
    expect(defaultRes.status).toBe(200);
    expect(defaultRes.body.data.map((item) => item.name)).toEqual(['Today', 'Tomorrow', 'Day 30']);
    expect(defaultRes.body.data.map((item) => item.daysUntil)).toEqual([0, 1, 30]);
    expect(defaultRes.body.data[0]).toMatchObject({
      category: 'Dev Tools',
      nextRenewalDate: futureDate(0),
      cost: 400,
      monthlyCost: 400,
      status: 'active',
    });
    expect(defaultRes.body.data[0]).not.toHaveProperty('userId');

    const oneDay = await request(app)
      .get(`${API}/analytics/upcoming?days=1`)
      .set(authHeader(token));
    expect(oneDay.status).toBe(200);
    expect(oneDay.body.data.map((item) => item.name)).toEqual(['Today', 'Tomorrow']);
    expect(oneDay.body.data.map((item) => item.daysUntil)).toEqual([0, 1]);

    const ninetyDays = await request(app)
      .get(`${API}/analytics/upcoming?days=90`)
      .set(authHeader(token));
    expect(ninetyDays.status).toBe(200);
    expect(ninetyDays.body.data.map((item) => item.name)).toEqual([
      'Today',
      'Tomorrow',
      'Day 30',
      'Day 31',
    ]);
  });

  it('treats an empty days query as the default 30 days', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'Day 30', nextRenewalDate: futureDate(30) });
    await createSubscription(token, { name: 'Day 31', nextRenewalDate: futureDate(31) });

    const res = await request(app).get(`${API}/analytics/upcoming?days=`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((item) => item.name)).toEqual(['Day 30']);
  });

  it.each(['days=0', 'days=91', 'days=-1', 'days=abc', 'days=1.5', 'unknown=1'])(
    'rejects invalid upcoming query "%s" with 400',
    async (query) => {
      const { token } = await registerUser();
      const res = await request(app)
        .get(`${API}/analytics/upcoming?${query}`)
        .set(authHeader(token));
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  it('isolates analytics data per user', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    await createSubscription(userA.token, {
      name: 'A Tool',
      category: 'Cloud',
      cost: 500,
      nextRenewalDate: futureDate(45),
    });
    await createSubscription(userB.token, {
      name: 'B Tool',
      category: 'Design',
      cost: 2400,
      billingCycle: 'yearly',
      nextRenewalDate: futureDate(3),
    });

    const summaryA = await request(app)
      .get(`${API}/analytics/summary`)
      .set(authHeader(userA.token));
    expect(summaryA.body.data).toEqual({ monthlyTotal: 500, yearlyProjection: 6000, activeCount: 1 });

    const categoriesA = await request(app)
      .get(`${API}/analytics/by-category`)
      .set(authHeader(userA.token));
    expect(categoriesA.body.data).toEqual([{ category: 'Cloud', monthlySpend: 500, count: 1 }]);

    const upcomingA = await request(app)
      .get(`${API}/analytics/upcoming`)
      .set(authHeader(userA.token));
    expect(upcomingA.body.data).toEqual([]);

    const summaryB = await request(app)
      .get(`${API}/analytics/summary`)
      .set(authHeader(userB.token));
    expect(summaryB.body.data).toEqual({ monthlyTotal: 200, yearlyProjection: 2400, activeCount: 1 });
  });

  it('lazy-refreshes renewals before computing analytics', async () => {
    const { token, user } = await registerUser();
    const dueTomorrow = futureDate(1);
    await Subscription.create({
      userId: user.id,
      name: 'Direct Tool',
      category: 'Cloud',
      cost: 100,
      billingCycle: 'monthly',
      nextRenewalDate: parseDateOnly(dueTomorrow),
    });

    // No notification exists until a read endpoint triggers ensureFreshForUser.
    expect(await Notification.countDocuments({ userId: user.id })).toBe(0);

    const upcoming = await request(app)
      .get(`${API}/analytics/upcoming`)
      .set(authHeader(token));
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.data).toHaveLength(1);
    expect(upcoming.body.data[0].name).toBe('Direct Tool');

    const notifications = await Notification.find({ userId: user.id }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].message).toBe('Direct Tool renews tomorrow');

    const subscription = await Subscription.findOne({ userId: user.id }).lean();
    expect(subscription.nextRenewalDate.getTime()).toBe(parseDateOnly(dueTomorrow).getTime());
    expect(startOfUTCDay().getTime()).toBeLessThanOrEqual(subscription.nextRenewalDate.getTime());
  });

  it('matches the hand-computed five-subscription fixture across cycles, decimals and ties', async () => {
    const { token } = await registerUser();
    const fixture = [
      { name: 'Cloud Monthly', category: 'Cloud', cost: 1200, billingCycle: 'monthly', nextRenewalDate: '2026-01-15' },
      { name: 'Design Quarterly', category: 'Design', cost: 300, billingCycle: 'quarterly', nextRenewalDate: '2026-04-15' },
      { name: 'Analytics Yearly', category: 'Analytics', cost: 1200, billingCycle: 'yearly', nextRenewalDate: '2027-01-15' },
      { name: 'Dev Monthly', category: 'Dev Tools', cost: 999.99, billingCycle: 'monthly', nextRenewalDate: '2026-02-15' },
      { name: 'Chat Yearly', category: 'Communication', cost: 600, billingCycle: 'yearly', nextRenewalDate: '2026-03-15' },
    ];

    for (const item of fixture) {
      const { response } = await createSubscription(token, item);
      expect(response.status).toBe(201);
    }

    // 1200 + 300/3 + 1200/12 + 999.99 + 600/12 = 2449.99; * 12 = 29399.88.
    const summary = await request(app).get(`${API}/analytics/summary`).set(authHeader(token));
    expect(summary.status).toBe(200);
    expect(summary.body.data).toEqual({
      monthlyTotal: 2449.99,
      yearlyProjection: 29399.88,
      activeCount: 5,
    });

    // Design and Analytics tie at 100; canonical category order puts Design first.
    const byCategory = await request(app)
      .get(`${API}/analytics/by-category`)
      .set(authHeader(token));
    expect(byCategory.status).toBe(200);
    expect(byCategory.body.data).toEqual([
      { category: 'Cloud', monthlySpend: 1200, count: 1 },
      { category: 'Dev Tools', monthlySpend: 999.99, count: 1 },
      { category: 'Design', monthlySpend: 100, count: 1 },
      { category: 'Analytics', monthlySpend: 100, count: 1 },
      { category: 'Communication', monthlySpend: 50, count: 1 },
    ]);
  });

  it('returns zero totals and empty arrays when only paused or cancelled subscriptions exist', async () => {
    const { token } = await registerUser();
    await createSubscription(token, {
      name: 'Paused Tool',
      category: 'Cloud',
      cost: 500,
      status: 'paused',
    });
    await createSubscription(token, {
      name: 'Cancelled Tool',
      category: 'Design',
      cost: 12000,
      billingCycle: 'yearly',
      status: 'cancelled',
    });

    const summary = await request(app).get(`${API}/analytics/summary`).set(authHeader(token));
    expect(summary.body.data).toEqual({ monthlyTotal: 0, yearlyProjection: 0, activeCount: 0 });

    const byCategory = await request(app)
      .get(`${API}/analytics/by-category`)
      .set(authHeader(token));
    expect(byCategory.body.data).toEqual([]);

    const upcoming = await request(app).get(`${API}/analytics/upcoming`).set(authHeader(token));
    expect(upcoming.body.data).toEqual([]);
  });

  it('handles the maximum allowed costs and string/ObjectId user ids in the pipelines', async () => {
    const { token, user } = await registerUser();
    await createSubscription(token, {
      name: 'Max Monthly',
      category: 'Cloud',
      cost: 1_000_000_000,
      billingCycle: 'monthly',
      nextRenewalDate: futureDate(10),
    });
    await createSubscription(token, {
      name: 'Max Yearly',
      category: 'Design',
      cost: 1_000_000_000,
      billingCycle: 'yearly',
      nextRenewalDate: futureDate(20),
    });

    const expectedSummary = {
      monthlyTotal: 1_083_333_333.33,
      yearlyProjection: 13_000_000_000,
      activeCount: 2,
    };
    const viaApi = await request(app).get(`${API}/analytics/summary`).set(authHeader(token));
    expect(viaApi.body.data).toEqual(expectedSummary);

    // The service casts a string userId to ObjectId; both forms behave identically.
    const asString = await analyticsService.getSummary(user.id);
    const asObjectId = await analyticsService.getSummary(new mongoose.Types.ObjectId(user.id));
    expect(asString).toEqual(expectedSummary);
    expect(asObjectId).toEqual(expectedSummary);

    const categoriesAsString = await analyticsService.getByCategory(user.id);
    expect(categoriesAsString).toEqual([
      { category: 'Cloud', monthlySpend: 1_000_000_000, count: 1 },
      { category: 'Design', monthlySpend: 83_333_333.33, count: 1 },
    ]);

    // A valid ObjectId for a different (nonexistent) user returns empty results.
    const other = new mongoose.Types.ObjectId();
    expect(await analyticsService.getSummary(String(other))).toEqual({
      monthlyTotal: 0,
      yearlyProjection: 0,
      activeCount: 0,
    });
    expect(await analyticsService.getByCategory(String(other))).toEqual([]);
  });
});
