const request = require('supertest');
const app = require('../../app');
const { startOfUTCDay, addDaysUTC, formatDateOnly } = require('../../utils/dates');

let counter = 0;

function uniqueEmail(prefix = 'user') {
  counter += 1;
  return `${prefix}_${Date.now()}_${counter}_${Math.random().toString(36).slice(2, 7)}@example.com`;
}

function futureDate(days = 20) {
  return formatDateOnly(addDaysUTC(startOfUTCDay(), days));
}

function authHeader(token) {
  return { Authorization: `Bearer ${token}` };
}

async function registerUser(overrides = {}) {
  const payload = {
    name: 'Test User',
    email: uniqueEmail(),
    password: 'password123',
    ...overrides,
  };
  const response = await request(app).post('/api/v1/auth/register').send(payload);
  return {
    token: response.body?.data?.token,
    user: response.body?.data?.user,
    credentials: payload,
    response,
  };
}

async function createSubscription(token, overrides = {}) {
  const payload = {
    name: 'GitHub Team',
    vendor: 'GitHub',
    category: 'Dev Tools',
    cost: 400,
    billingCycle: 'monthly',
    nextRenewalDate: futureDate(20),
    seats: 5,
    owner: 'Priya',
    ...overrides,
  };
  const response = await request(app)
    .post('/api/v1/subscriptions')
    .set(authHeader(token))
    .send(payload);
  return { subscription: response.body?.data, payload, response };
}

module.exports = {
  app,
  request,
  uniqueEmail,
  futureDate,
  authHeader,
  registerUser,
  createSubscription,
};
