const env = require('../../config/env');
const User = require('../../models/User');
const Subscription = require('../../models/Subscription');
const Notification = require('../../models/Notification');
const { startOfUTCDay, addDaysUTC, formatDateOnly, parseDateOnly } = require('../../utils/dates');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const { app, request, registerUser } = require('../helpers/api');

const API = '/api/v1';
const CRON_URL = `${API}/internal/cron/renewals`;
const SECRET = 'test-cron-secret-value-0123456789';
const originalCronSecret = env.cronSecret;

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);
afterEach(() => {
  env.cronSecret = originalCronSecret;
});

describe('internal cron renewals endpoint', () => {
  it('returns 404 when CRON_SECRET is not configured', async () => {
    env.cronSecret = '';

    for (const method of ['get', 'post']) {
      const res = await request(app)[method](CRON_URL).set('Authorization', `Bearer ${SECRET}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    }
  });

  it('returns 401 for missing or wrong secrets without running the sweep', async () => {
    env.cronSecret = SECRET;
    const { user } = await registerUser();
    const today = startOfUTCDay();
    await User.updateOne({ _id: user.id }, { $set: { alertDays: 7 } });
    const past = await Subscription.create({
      userId: user.id,
      name: 'Past Tool',
      category: 'Dev Tools',
      cost: 100,
      billingCycle: 'monthly',
      nextRenewalDate: addDaysUTC(today, -2),
      status: 'active',
      autoRenew: true,
    });

    const cases = [
      ['missing header', {}],
      ['wrong bearer of same length', { Authorization: `Bearer ${'x'.repeat(SECRET.length)}` }],
      ['wrong short bearer', { Authorization: 'Bearer short' }],
      ['wrong x-cron-secret', { 'x-cron-secret': 'not-the-secret' }],
      ['empty bearer', { Authorization: 'Bearer ' }],
    ];

    for (const [label, headers] of cases) {
      for (const method of ['get', 'post']) {
        const res = await request(app)[method](CRON_URL).set(headers);
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('UNAUTHORIZED');
        expect(res.body.error.message).toBe('Invalid cron secret');
      }
    }

    // None of the rejected attempts changed data.
    const unchanged = await Subscription.findById(past._id).lean();
    expect(formatDateOnly(unchanged.nextRenewalDate)).toBe(formatDateOnly(addDaysUTC(today, -2)));
    expect(await Notification.countDocuments({ userId: user.id })).toBe(0);
  });

  it('runs an idempotent sweep for Bearer and x-cron-secret callers (GET and POST)', async () => {
    env.cronSecret = SECRET;
    const { user } = await registerUser();
    const today = startOfUTCDay();
    await User.updateOne({ _id: user.id }, { $set: { alertDays: 1 } });

    const pastRoll = await Subscription.create({
      userId: user.id,
      name: 'Rolling Tool',
      category: 'Dev Tools',
      cost: 100,
      billingCycle: 'monthly',
      nextRenewalDate: addDaysUTC(today, -75),
      status: 'active',
      autoRenew: true,
    });
    const pastExpire = await Subscription.create({
      userId: user.id,
      name: 'Expiring Tool',
      category: 'Design',
      cost: 200,
      billingCycle: 'monthly',
      nextRenewalDate: addDaysUTC(today, -2),
      status: 'active',
      autoRenew: false,
    });
    const dueSoon = await Subscription.create({
      userId: user.id,
      name: 'Due Soon',
      category: 'Cloud',
      cost: 300,
      billingCycle: 'monthly',
      nextRenewalDate: addDaysUTC(today, 1),
      status: 'active',
      autoRenew: true,
    });

    const first = await request(app)
      .get(CRON_URL)
      .set('Authorization', `Bearer ${SECRET}`);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({
      success: true,
      data: { rolled: 1, cancelled: 1, notified: 1, users: 1 },
    });
    expect(JSON.stringify(first.body)).not.toContain(SECRET);

    const rolled = await Subscription.findById(pastRoll._id).lean();
    expect(rolled.nextRenewalDate >= today).toBe(true);
    expect(rolled.nextRenewalDate.getTime()).toBe(
      parseDateOnly(formatDateOnly(rolled.nextRenewalDate)).getTime(),
    );
    expect((await Subscription.findById(pastExpire._id).lean()).status).toBe('cancelled');
    expect((await Subscription.findById(dueSoon._id).lean()).status).toBe('active');

    const notifications = await Notification.find({ userId: user.id }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].message).toBe('Due Soon renews tomorrow');
    expect(formatDateOnly(notifications[0].dueDate)).toBe(formatDateOnly(addDaysUTC(today, 1)));

    // POST with x-cron-secret is accepted and idempotent.
    const second = await request(app).post(CRON_URL).set('x-cron-secret', SECRET);
    expect(second.status).toBe(200);
    expect(second.body).toEqual({
      success: true,
      data: { rolled: 0, cancelled: 0, notified: 1, users: 1 },
    });
    expect(await Notification.countDocuments({ userId: user.id })).toBe(1);
  });

  it('sweeps multiple users and reports distinct user count', async () => {
    env.cronSecret = SECRET;
    const today = startOfUTCDay();
    const userA = await registerUser();
    const userB = await registerUser();

    for (const owner of [userA, userB]) {
      await Subscription.create({
        userId: owner.user.id,
        name: 'Shared Plan',
        category: 'Cloud',
        cost: 50,
        billingCycle: 'monthly',
        nextRenewalDate: addDaysUTC(today, 2),
        status: 'active',
        autoRenew: true,
      });
    }

    const res = await request(app).post(CRON_URL).set('Authorization', `Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ rolled: 0, cancelled: 0, notified: 2, users: 2 });
    expect(await Notification.countDocuments()).toBe(2);
  });
});
