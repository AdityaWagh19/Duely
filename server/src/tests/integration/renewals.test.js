const User = require('../../models/User');
const Subscription = require('../../models/Subscription');
const Notification = require('../../models/Notification');
const renewalService = require('../../services/renewal.service');
const notificationService = require('../../services/notification.service');
const {
  parseDateOnly,
  formatDateOnly,
  startOfUTCDay,
  addDaysUTC,
  addMonthsUTC,
  diffInDaysUTC,
} = require('../../utils/dates');
const { MAX_ROLL_ITERATIONS } = renewalService;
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
const FIXED_NOW = parseDateOnly('2026-06-15');

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

function rawSubscription(userId, overrides = {}) {
  return {
    userId,
    name: 'Tool',
    category: 'Dev Tools',
    cost: 100,
    billingCycle: 'monthly',
    nextRenewalDate: parseDateOnly('2026-07-01'),
    status: 'active',
    autoRenew: true,
    ...overrides,
  };
}

async function setAlertDays(userId, alertDays) {
  await User.updateOne({ _id: userId }, { $set: { alertDays } });
}

describe('renewal sweep (fixed clock)', () => {
  it('rolls past auto-renew dates across multiple cycles and month-end clamping', async () => {
    const { user } = await registerUser();
    const userId = user.id;

    // Jan 31 -> Feb 28 -> Mar 28 -> Apr 28 -> May 28 -> Jun 28 (stops after today).
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Month End',
        nextRenewalDate: parseDateOnly('2026-01-31'),
      }),
    );
    // Dec 31 + 3 months = Mar 31 (< Jun 15) + 3 months = Jun 30.
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Quarterly',
        billingCycle: 'quarterly',
        nextRenewalDate: parseDateOnly('2025-12-31'),
      }),
    );
    // 2024-06-15 -> 2025-06-15 -> 2026-06-15 (lands on today and stops).
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Yearly',
        billingCycle: 'yearly',
        nextRenewalDate: parseDateOnly('2024-06-15'),
      }),
    );
    // Future dates and inactive statuses are untouched.
    await Subscription.create(
      rawSubscription(userId, { name: 'Future', nextRenewalDate: parseDateOnly('2026-07-01') }),
    );
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Paused Past',
        status: 'paused',
        nextRenewalDate: parseDateOnly('2026-01-01'),
      }),
    );
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Cancelled Past',
        status: 'cancelled',
        nextRenewalDate: parseDateOnly('2026-01-01'),
      }),
    );

    const counts = await renewalService.sweepUser(userId, FIXED_NOW);
    expect(counts).toEqual({ rolled: 3, cancelled: 0, notified: 1 });

    const byName = Object.fromEntries(
      (await Subscription.find({ userId }).lean()).map((doc) => [
        doc.name,
        formatDateOnly(doc.nextRenewalDate),
      ]),
    );
    expect(byName).toEqual({
      'Month End': '2026-06-28',
      Quarterly: '2026-06-30',
      Yearly: '2026-06-15',
      Future: '2026-07-01',
      'Paused Past': '2026-01-01',
      'Cancelled Past': '2026-01-01',
    });

    // Only the rolled yearly subscription now sits inside the default 7-day window.
    const notifications = await Notification.find({ userId }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].message).toBe('Yearly renews today');
    expect(formatDateOnly(notifications[0].dueDate)).toBe('2026-06-15');

    // Running again is a no-op for rolling and creates no duplicates.
    const second = await renewalService.sweepUser(userId, FIXED_NOW);
    expect(second).toEqual({ rolled: 0, cancelled: 0, notified: 1 });
    expect(await Notification.countDocuments({ userId })).toBe(1);
  });

  it('stops rolling after the iteration guard for extreme past dates', async () => {
    const { user } = await registerUser();
    const extremePast = parseDateOnly('1900-01-01');
    await Subscription.create(
      rawSubscription(user.id, { name: 'Ancient', nextRenewalDate: extremePast }),
    );

    await renewalService.sweepUser(user.id, FIXED_NOW);
    const doc = await Subscription.findOne({ userId: user.id }).lean();
    const expected = addMonthsUTC(extremePast, MAX_ROLL_ITERATIONS);
    expect(doc.nextRenewalDate.getTime()).toBe(expected.getTime());
    expect(doc.nextRenewalDate < FIXED_NOW).toBe(true);
  });

  it('cancels past non-auto-renew subscriptions and removes their notifications', async () => {
    const { user } = await registerUser();
    const userId = user.id;
    await setAlertDays(userId, 7);

    const expired = await Subscription.create(
      rawSubscription(userId, {
        name: 'Expired Tool',
        autoRenew: false,
        nextRenewalDate: parseDateOnly('2026-06-01'),
      }),
    );
    await Notification.create({
      userId,
      subscriptionId: expired._id,
      type: 'renewal',
      message: 'Expired Tool expires in 1 day',
      dueDate: parseDateOnly('2026-06-14'),
    });
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Upcoming Tool',
        nextRenewalDate: parseDateOnly('2026-06-17'),
      }),
    );

    const counts = await renewalService.sweepUser(userId, FIXED_NOW);
    expect(counts).toEqual({ rolled: 0, cancelled: 1, notified: 1 });

    const cancelled = await Subscription.findById(expired._id).lean();
    expect(cancelled.status).toBe('cancelled');
    expect(formatDateOnly(cancelled.nextRenewalDate)).toBe('2026-06-01');

    const notifications = await Notification.find({ userId }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].subscriptionId.equals(expired._id)).toBe(false);
    expect(notifications[0].message).toBe('Upcoming Tool renews in 2 days');
    expect(formatDateOnly(notifications[0].dueDate)).toBe('2026-06-17');

    const second = await renewalService.sweepUser(userId, FIXED_NOW);
    expect(second).toEqual({ rolled: 0, cancelled: 0, notified: 1 });
    expect(await Notification.countDocuments({ userId })).toBe(1);
  });

  it('creates alerts inclusively inside alertDays with renews/expires wording', async () => {
    const { user } = await registerUser();
    const userId = user.id;
    await setAlertDays(userId, 7);

    const cases = [
      { name: 'Today Tool', autoRenew: true, date: '2026-06-15' },
      { name: 'Tomorrow Tool', autoRenew: true, date: '2026-06-16' },
      { name: 'Week Tool', autoRenew: true, date: '2026-06-22' },
      { name: 'Expire Day 3', autoRenew: false, date: '2026-06-18' },
    ];
    for (const item of cases) {
      await Subscription.create(
        rawSubscription(userId, {
          name: item.name,
          autoRenew: item.autoRenew,
          nextRenewalDate: parseDateOnly(item.date),
        }),
      );
    }

    // Outside the window (8 days) and inactive items must not produce alerts.
    await Subscription.create(
      rawSubscription(userId, { name: 'Too Far', nextRenewalDate: parseDateOnly('2026-06-23') }),
    );
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Paused Soon',
        status: 'paused',
        nextRenewalDate: parseDateOnly('2026-06-16'),
      }),
    );
    await Subscription.create(
      rawSubscription(userId, {
        name: 'Cancelled Soon',
        status: 'cancelled',
        nextRenewalDate: parseDateOnly('2026-06-16'),
      }),
    );

    const counts = await renewalService.sweepUser(userId, FIXED_NOW);
    expect(counts).toEqual({ rolled: 0, cancelled: 0, notified: 4 });

    const notifications = await Notification.find({ userId }).lean();
    expect(notifications).toHaveLength(4);
    const byMessage = Object.fromEntries(
      notifications.map((doc) => [doc.message, formatDateOnly(doc.dueDate)]),
    );
    expect(byMessage).toEqual({
      'Today Tool renews today': '2026-06-15',
      'Tomorrow Tool renews tomorrow': '2026-06-16',
      'Week Tool renews in 7 days': '2026-06-22',
      'Expire Day 3 expires in 3 days': '2026-06-18',
    });
    for (const doc of notifications) {
      expect(doc.readAt).toBeNull();
      expect(doc.type).toBe('renewal');
    }
  });

  it('preserves read state and notification identity across refreshes while updating wording', async () => {
    const { user } = await registerUser();
    const userId = user.id;
    await setAlertDays(userId, 7);

    const subscription = await Subscription.create(
      rawSubscription(userId, { name: 'Figma', nextRenewalDate: parseDateOnly('2026-06-18') }),
    );

    await renewalService.sweepUser(userId, FIXED_NOW);
    const first = await Notification.findOne({ userId }).lean();
    expect(first.message).toBe('Figma renews in 3 days');

    const read = await notificationService.markRead(userId, String(first._id));
    const readAt = read.readAt;
    expect(typeof readAt).toBe('string');

    // Simulate later days: wording changes with the date, and a rename updates the message.
    await Subscription.updateOne({ _id: subscription._id }, { $set: { name: 'Figma Org' } });
    const nextDay = addDaysUTC(FIXED_NOW, 1);
    const counts = await renewalService.sweepUser(userId, nextDay);
    expect(counts).toEqual({ rolled: 0, cancelled: 0, notified: 1 });

    const notifications = await Notification.find({ userId }).lean();
    expect(notifications).toHaveLength(1);
    expect(String(notifications[0]._id)).toBe(String(first._id));
    expect(notifications[0].message).toBe('Figma Org renews in 2 days');
    expect(notifications[0].readAt).not.toBeNull();
    expect(notifications[0].readAt.toISOString()).toBe(readAt);
  });

  it('deduplicates concurrent forced refreshes and creates one alert per renewal date', async () => {
    const { user } = await registerUser();
    const userId = user.id;
    await Subscription.create(
      rawSubscription(userId, { name: 'Concurrent', nextRenewalDate: futureDate(2) }),
    );

    const results = await Promise.all([
      renewalService.ensureFreshForUser(userId, { force: true }),
      renewalService.ensureFreshForUser(userId, { force: true }),
      renewalService.ensureFreshForUser(userId, { force: true }),
    ]);
    expect(results.some((result) => result && result.notified === 1)).toBe(true);
    expect(await Notification.countDocuments({ userId })).toBe(1);
  });

  it('throttles non-forced lazy refresh once per user per UTC day; force bypasses it', async () => {
    const { user } = await registerUser();
    const userId = user.id;

    // First call on a fresh user runs (and marks the throttle for today).
    const first = await renewalService.ensureFreshForUser(userId);
    expect(first).toEqual({ rolled: 0, cancelled: 0, notified: 0 });

    // A subscription inserted afterwards is not swept by a throttled call.
    const past = await Subscription.create(
      rawSubscription(userId, {
        name: 'Late Insert',
        autoRenew: false,
        nextRenewalDate: addDaysUTC(startOfUTCDay(), -2),
      }),
    );
    const throttled = await renewalService.ensureFreshForUser(userId);
    expect(throttled).toBeUndefined();
    expect((await Subscription.findById(past._id).lean()).status).toBe('active');

    // A forced call picks it up immediately.
    const forced = await renewalService.ensureFreshForUser(userId, { force: true });
    expect(forced.cancelled).toBe(1);
    expect((await Subscription.findById(past._id).lean()).status).toBe('cancelled');
  });
});

describe('renewal lifecycle through the API', () => {
  it('normalizes a past date immediately on create and generates its alert', async () => {
    const { token, user } = await registerUser();
    const today = startOfUTCDay();
    const start = addDaysUTC(today, -27);
    const expected = addMonthsUTC(start, 1);
    const daysUntil = diffInDaysUTC(expected, today);
    expect(daysUntil).toBeGreaterThanOrEqual(1);
    expect(daysUntil).toBeLessThanOrEqual(7);

    const { subscription, response } = await createSubscription(token, {
      name: 'Backdated Tool',
      nextRenewalDate: formatDateOnly(start),
    });
    expect(response.status).toBe(201);
    expect(subscription.nextRenewalDate).toBe(formatDateOnly(expected));
    expect(subscription.status).toBe('active');

    const notifications = await request(app)
      .get(`${API}/notifications`)
      .set(authHeader(token));
    expect(notifications.status).toBe(200);
    expect(notifications.body.data).toHaveLength(1);
    expect(notifications.body.data[0]).toMatchObject({
      subscriptionId: subscription.id,
      type: 'renewal',
      message: `Backdated Tool renews in ${daysUntil} days`,
      dueDate: formatDateOnly(expected),
      readAt: null,
    });

    // Confirm the stored document belongs to the right user.
    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(formatDateOnly(stored.nextRenewalDate)).toBe(formatDateOnly(expected));
  });

  it('regenerates alerts when a subscription is edited and removes them on pause/delete', async () => {
    const { token } = await registerUser();
    const dueDate = futureDate(3);
    const { subscription } = await createSubscription(token, {
      name: 'Old Name',
      nextRenewalDate: dueDate,
    });
    expect(subscription.name).toBe('Old Name');

    const initial = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(initial.body.data).toHaveLength(1);
    const oldNotificationId = initial.body.data[0].id;
    expect(initial.body.data[0].message).toBe('Old Name renews in 3 days');

    // Rename: old alert is replaced by a new one referencing the new name.
    const renamed = await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ name: 'New Name' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.name).toBe('New Name');

    const afterRename = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(afterRename.body.data).toHaveLength(1);
    expect(afterRename.body.data[0].message).toBe('New Name renews in 3 days');
    expect(afterRename.body.meta.unreadCount).toBe(1);

    const oldRead = await request(app)
      .patch(`${API}/notifications/${oldNotificationId}/read`)
      .set(authHeader(token));
    expect(oldRead.status).toBe(404);

    // Pause: alert disappears; re-activate: alert returns.
    await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ status: 'paused' });
    const afterPause = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(afterPause.body.data).toEqual([]);
    expect(afterPause.body.meta.unreadCount).toBe(0);

    await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ status: 'active' });
    const afterResume = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(afterResume.body.data).toHaveLength(1);
    expect(afterResume.body.data[0].message).toBe('New Name renews in 3 days');

    // A second subscription's alert must survive deleting the first.
    await createSubscription(token, { name: 'Keep Me', nextRenewalDate: futureDate(2) });
    const both = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(both.body.data).toHaveLength(2);

    const deleted = await request(app)
      .delete(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token));
    expect(deleted.status).toBe(204);

    const remaining = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(remaining.body.data).toHaveLength(1);
    expect(remaining.body.data[0].message).toBe('Keep Me renews in 2 days');
  });

  it('cancels immediately when a subscription is edited to a past date without auto-renew', async () => {
    const { token } = await registerUser();
    const { subscription } = await createSubscription(token, {
      name: 'No Renew Tool',
      nextRenewalDate: futureDate(3),
    });

    const before = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(before.body.data).toHaveLength(1);

    const patched = await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ nextRenewalDate: futureDate(-2), autoRenew: false });
    expect(patched.status).toBe(200);
    expect(patched.body.data.status).toBe('cancelled');
    expect(patched.body.data.nextRenewalDate).toBe(futureDate(-2));

    const after = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(after.body.data).toEqual([]);
  });

  it('refreshes alerts immediately when PATCH /auth/me widens alertDays', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'Ten Day Tool', nextRenewalDate: futureDate(10) });

    const before = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(before.body.data).toEqual([]);

    const expanded = await request(app)
      .patch(`${API}/auth/me`)
      .set(authHeader(token))
      .send({ alertDays: 14 });
    expect(expanded.status).toBe(200);
    expect(expanded.body.data.user.alertDays).toBe(14);

    const after = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(after.body.data).toHaveLength(1);
    expect(after.body.data[0].message).toBe('Ten Day Tool renews in 10 days');
    expect(after.body.data[0].dueDate).toBe(futureDate(10));

    // Unrelated profile edits leave alerts intact.
    const renamed = await request(app)
      .patch(`${API}/auth/me`)
      .set(authHeader(token))
      .send({ name: 'Priya Updated' });
    expect(renamed.status).toBe(200);
    const still = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(still.body.data).toHaveLength(1);
  });
});
