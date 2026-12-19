const mongoose = require('mongoose');
const Notification = require('../../models/Notification');
const Subscription = require('../../models/Subscription');
const { parseDateOnly } = require('../../utils/dates');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const {
  app,
  request,
  registerUser,
  authHeader,
  futureDate,
} = require('../helpers/api');

const API = '/api/v1';

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

async function insertNotification(userId, overrides = {}) {
  return Notification.create({
    userId,
    subscriptionId: new mongoose.Types.ObjectId(),
    type: 'renewal',
    message: 'Tool renews soon',
    dueDate: parseDateOnly(futureDate(2)),
    ...overrides,
  });
}

function notificationUrl(id) {
  return `${API}/notifications/${id}/read`;
}

describe('notification endpoints', () => {
  it('require authentication', async () => {
    expect((await request(app).get(`${API}/notifications`)).status).toBe(401);
    expect(
      (await request(app).patch(`${API}/notifications/${new mongoose.Types.ObjectId()}/read`)).status,
    ).toBe(401);
    expect((await request(app).post(`${API}/notifications/read-all`)).status).toBe(401);
  });

  it('returns an empty list and zero unread count for a new account', async () => {
    const { token } = await registerUser();
    const res = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: [], meta: { unreadCount: 0 } });
  });

  it('returns the latest 50 notifications unread-first and counts all unread', async () => {
    const { token, user } = await registerUser();
    const userId = user.id;
    const createdAt = parseDateOnly(futureDate(10));

    // 3 unread notifications, inserted oldest to newest.
    for (const label of ['Unread 1', 'Unread 2', 'Unread 3']) {
      await Notification.create({
        userId,
        subscriptionId: new mongoose.Types.ObjectId(),
        message: label,
        dueDate: createdAt,
      });
    }
    // 52 read notifications, inserted oldest to newest.
    for (let i = 1; i <= 52; i += 1) {
      await Notification.create({
        userId,
        subscriptionId: new mongoose.Types.ObjectId(),
        message: `Read ${i}`,
        dueDate: createdAt,
        readAt: new Date(),
      });
    }

    const res = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(50);
    expect(res.body.meta).toEqual({ unreadCount: 3 });

    const messages = res.body.data.map((item) => item.message);
    expect(messages.slice(0, 3)).toEqual(['Unread 3', 'Unread 2', 'Unread 1']);
    expect(messages.slice(3)).toEqual(
      Array.from({ length: 47 }, (_, index) => `Read ${52 - index}`),
    );

    expect(res.body.data[0]).toMatchObject({
      type: 'renewal',
      readAt: null,
    });
    expect(res.body.data[0]).not.toHaveProperty('userId');
    expect(res.body.data[0]).not.toHaveProperty('_id');
    expect(typeof res.body.data[0].dueDate).toBe('string');
    expect(res.body.data[0].dueDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof res.body.data[3].readAt).toBe('string');
  });

  it('marks one notification read, preserves readAt on repeat, and isolates users', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    const notification = await insertNotification(userA.user.id, { message: 'A alert' });
    const second = await insertNotification(userA.user.id, { message: 'A second' });

    const firstRead = await request(app)
      .patch(notificationUrl(notification.id))
      .set(authHeader(userA.token));
    expect(firstRead.status).toBe(200);
    expect(firstRead.body.data.id).toBe(notification.id);
    expect(firstRead.body.data.message).toBe('A alert');
    expect(typeof firstRead.body.data.readAt).toBe('string');
    const readAt = firstRead.body.data.readAt;

    const repeat = await request(app)
      .patch(notificationUrl(notification.id))
      .set(authHeader(userA.token));
    expect(repeat.status).toBe(200);
    expect(repeat.body.data.readAt).toBe(readAt);

    const listA = await request(app).get(`${API}/notifications`).set(authHeader(userA.token));
    expect(listA.body.meta.unreadCount).toBe(1);
    expect(listA.body.data.find((item) => item.id === notification.id).readAt).toBe(readAt);
    expect(listA.body.data.find((item) => item.id === second.id).readAt).toBeNull();

    const foreign = await request(app)
      .patch(notificationUrl(second.id))
      .set(authHeader(userB.token));
    expect(foreign.status).toBe(404);
    expect(foreign.body.error.code).toBe('NOT_FOUND');

    const unchanged = await Notification.findById(second.id).lean();
    expect(unchanged.readAt).toBeNull();
  });

  it('returns 400 for a malformed id and 404 for a missing notification', async () => {
    const { token } = await registerUser();

    const malformed = await request(app)
      .patch(`${API}/notifications/not-an-id/read`)
      .set(authHeader(token));
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('VALIDATION_ERROR');

    const missing = await request(app)
      .patch(notificationUrl(new mongoose.Types.ObjectId()))
      .set(authHeader(token));
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });

  it('marks all of a user\'s unread notifications read without touching other users', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    await insertNotification(userA.user.id, { message: 'A1' });
    await insertNotification(userA.user.id, { message: 'A2' });
    await insertNotification(userA.user.id, { message: 'A read', readAt: new Date() });
    const bNotification = await insertNotification(userB.user.id, { message: 'B1' });

    const first = await request(app)
      .post(`${API}/notifications/read-all`)
      .set(authHeader(userA.token));
    expect(first.status).toBe(200);
    expect(first.body.data).toEqual({ updated: 2 });

    const second = await request(app)
      .post(`${API}/notifications/read-all`)
      .set(authHeader(userA.token));
    expect(second.status).toBe(200);
    expect(second.body.data).toEqual({ updated: 0 });

    const listA = await request(app).get(`${API}/notifications`).set(authHeader(userA.token));
    expect(listA.body.meta.unreadCount).toBe(0);
    expect(listA.body.data.every((item) => typeof item.readAt === 'string')).toBe(true);

    const listB = await request(app).get(`${API}/notifications`).set(authHeader(userB.token));
    expect(listB.body.meta.unreadCount).toBe(1);
    expect(listB.body.data[0].id).toBe(bNotification.id);
    expect(listB.body.data[0].readAt).toBeNull();
  });

  it('lazy-refreshes renewals before listing notifications without duplicating alerts', async () => {
    const { token, user } = await registerUser();
    await Subscription.create({
      userId: user.id,
      name: 'Direct Tool',
      category: 'Cloud',
      cost: 100,
      billingCycle: 'monthly',
      nextRenewalDate: parseDateOnly(futureDate(1)),
    });

    const first = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(first.status).toBe(200);
    expect(first.body.meta.unreadCount).toBe(1);
    expect(first.body.data).toHaveLength(1);
    expect(first.body.data[0]).toMatchObject({
      type: 'renewal',
      message: 'Direct Tool renews tomorrow',
      dueDate: futureDate(1),
      readAt: null,
    });

    const second = await request(app).get(`${API}/notifications`).set(authHeader(token));
    expect(second.body.data).toHaveLength(1);
    expect(second.body.data[0].id).toBe(first.body.data[0].id);
    expect(await Notification.countDocuments({ userId: user.id })).toBe(1);
  });
});
