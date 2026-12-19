const mongoose = require('mongoose');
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

const basePayload = () => ({
  name: 'GitHub Team',
  vendor: 'GitHub',
  category: 'Dev Tools',
  cost: 4200,
  billingCycle: 'monthly',
  nextRenewalDate: futureDate(15),
  seats: 5,
  owner: 'Priya',
});

describe('POST /subscriptions', () => {
  it('creates a subscription with computed monthlyCost, defaults and date-only date', async () => {
    const { token } = await registerUser();
    const renewal = futureDate(15);
    const res = await request(app)
      .post(`${API}/subscriptions`)
      .set(authHeader(token))
      .send({ name: 'Figma Organization', category: 'Design', cost: 1200, billingCycle: 'yearly', nextRenewalDate: renewal });

    expect(res.status).toBe(201);
    const sub = res.body.data;
    expect(sub).toMatchObject({
      name: 'Figma Organization',
      vendor: null,
      category: 'Design',
      cost: 1200,
      billingCycle: 'yearly',
      monthlyCost: 100,
      nextRenewalDate: renewal,
      seats: 1,
      status: 'active',
      autoRenew: true,
      owner: null,
      notes: null,
    });
    expect(sub.id).toMatch(/^[a-f0-9]{24}$/);
    expect(sub).not.toHaveProperty('_id');
    expect(sub).not.toHaveProperty('userId');
    expect(sub).not.toHaveProperty('__v');

    const fetched = await request(app)
      .get(`${API}/subscriptions/${sub.id}`)
      .set(authHeader(token));
    expect(fetched.status).toBe(200);
    expect(fetched.body.data).toEqual(sub);
  });

  it('rounds monthlyCost only at output (quarterly and yearly)', async () => {
    const { token } = await registerUser();
    const quarterly = await createSubscription(token, { cost: 100, billingCycle: 'quarterly' });
    const yearly = await createSubscription(token, { cost: 100, billingCycle: 'yearly' });
    const monthly = await createSubscription(token, { cost: 100, billingCycle: 'monthly' });
    expect(quarterly.subscription.monthlyCost).toBe(33.33);
    expect(yearly.subscription.monthlyCost).toBe(8.33);
    expect(monthly.subscription.monthlyCost).toBe(100);
  });

  it('trims text fields and stores blank optional fields as null', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post(`${API}/subscriptions`)
      .set(authHeader(token))
      .send({
        ...basePayload(),
        name: '  Slack  ',
        vendor: '   ',
        owner: '  Maya  ',
        notes: '  Team chat  ',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe('Slack');
    expect(res.body.data.vendor).toBeNull();
    expect(res.body.data.owner).toBe('Maya');
    expect(res.body.data.notes).toBe('Team chat');
  });

  it('accepts zero cost and explicit nullable optional fields', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post(`${API}/subscriptions`)
      .set(authHeader(token))
      .send({ ...basePayload(), cost: 0, vendor: null, owner: '', notes: null, status: 'paused', autoRenew: false });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      cost: 0,
      monthlyCost: 0,
      vendor: null,
      owner: null,
      notes: null,
      status: 'paused',
      autoRenew: false,
    });
  });

  const invalidCreations = [
    ['missing name', { name: undefined }, 'name'],
    ['missing category', { category: undefined }, 'category'],
    ['missing cost', { cost: undefined }, 'cost'],
    ['missing billingCycle', { billingCycle: undefined }, 'billingCycle'],
    ['missing nextRenewalDate', { nextRenewalDate: undefined }, 'nextRenewalDate'],
    ['negative cost', { cost: -1 }, 'cost'],
    ['string cost', { cost: '100' }, 'cost'],
    ['cost above max', { cost: 1_000_000_001 }, 'cost'],
    ['unknown category', { category: 'Travel' }, 'category'],
    ['invalid billing cycle', { billingCycle: 'weekly' }, 'billingCycle'],
    ['impossible date', { nextRenewalDate: '2027-02-30' }, 'nextRenewalDate'],
    ['wrong date format', { nextRenewalDate: '15-01-2027' }, 'nextRenewalDate'],
    ['zero seats', { seats: 0 }, 'seats'],
    ['fractional seats', { seats: 1.5 }, 'seats'],
    ['non-string seats', { seats: '5' }, 'seats'],
    ['autoRenew not boolean', { autoRenew: 'yes' }, 'autoRenew'],
    ['invalid status', { status: 'deleted' }, 'status'],
    ['vendor too long', { vendor: 'v'.repeat(81) }, 'vendor'],
    ['owner too long', { owner: 'o'.repeat(81) }, 'owner'],
    ['notes too long', { notes: 'n'.repeat(501) }, 'notes'],
  ];

  it.each(invalidCreations)('rejects %s with 400', async (_label, override, field) => {
    const { token } = await registerUser();
    const payload = { ...basePayload(), ...override };
    for (const [key, value] of Object.entries(override)) {
      if (value === undefined) delete payload[key];
    }
    const res = await request(app).post(`${API}/subscriptions`).set(authHeader(token)).send(payload);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.some((detail) => detail.field === field)).toBe(true);
  });

  it('rejects unknown fields', async () => {
    const { token } = await registerUser();
    const res = await request(app)
      .post(`${API}/subscriptions`)
      .set(authHeader(token))
      .send({ ...basePayload(), seatsUsed: 3 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('requires authentication', async () => {
    const res = await request(app).post(`${API}/subscriptions`).send(basePayload());
    expect(res.status).toBe(401);
  });
});

describe('GET /subscriptions', () => {
  async function seedList(token) {
    await createSubscription(token, {
      name: 'AWS',
      vendor: 'Amazon',
      category: 'Cloud',
      cost: 1200,
      billingCycle: 'yearly',
      nextRenewalDate: futureDate(25),
      owner: 'Ops',
    });
    await createSubscription(token, {
      name: 'Figma',
      vendor: 'Figma Inc',
      category: 'Design',
      cost: 300,
      billingCycle: 'quarterly',
      nextRenewalDate: futureDate(5),
      owner: 'Maya',
    });
    await createSubscription(token, {
      name: 'Slack',
      vendor: 'Salesforce',
      category: 'Communication',
      cost: 600,
      billingCycle: 'monthly',
      nextRenewalDate: futureDate(15),
      owner: 'Ops',
      status: 'paused',
    });
  }

  it('lists with defaults sorted by nextRenewalDate ascending and pagination meta', async () => {
    const { token } = await registerUser();
    await seedList(token);

    const res = await request(app).get(`${API}/subscriptions`).set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((item) => item.name)).toEqual(['Figma', 'Slack', 'AWS']);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3, totalPages: 1 });
  });

  it('paginates results', async () => {
    const { token } = await registerUser();
    await seedList(token);

    const page1 = await request(app).get(`${API}/subscriptions?page=1&limit=2`).set(authHeader(token));
    expect(page1.body.data.map((item) => item.name)).toEqual(['Figma', 'Slack']);
    expect(page1.body.meta).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });

    const page2 = await request(app).get(`${API}/subscriptions?page=2&limit=2`).set(authHeader(token));
    expect(page2.body.data.map((item) => item.name)).toEqual(['AWS']);
    expect(page2.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });

    const page5 = await request(app).get(`${API}/subscriptions?page=5&limit=2`).set(authHeader(token));
    expect(page5.status).toBe(200);
    expect(page5.body.data).toEqual([]);
    expect(page5.body.meta.page).toBe(5);
  });

  it('filters by category and status, alone and combined', async () => {
    const { token } = await registerUser();
    await seedList(token);

    const design = await request(app).get(`${API}/subscriptions?category=Design`).set(authHeader(token));
    expect(design.body.data.map((item) => item.name)).toEqual(['Figma']);

    const paused = await request(app).get(`${API}/subscriptions?status=paused`).set(authHeader(token));
    expect(paused.body.data.map((item) => item.name)).toEqual(['Slack']);

    const combined = await request(app)
      .get(`${API}/subscriptions?category=Design&status=paused`)
      .set(authHeader(token));
    expect(combined.status).toBe(200);
    expect(combined.body.data).toEqual([]);
    expect(combined.body.meta.total).toBe(0);
  });

  it('searches name, vendor and owner case-insensitively', async () => {
    const { token } = await registerUser();
    await seedList(token);

    const byName = await request(app).get(`${API}/subscriptions?q=figma`).set(authHeader(token));
    expect(byName.body.data.map((item) => item.name)).toEqual(['Figma']);

    const byVendor = await request(app).get(`${API}/subscriptions?q=amazon`).set(authHeader(token));
    expect(byVendor.body.data.map((item) => item.name)).toEqual(['AWS']);

    const byOwner = await request(app).get(`${API}/subscriptions?q=ops`).set(authHeader(token));
    expect(byOwner.body.data.map((item) => item.name)).toEqual(['Slack', 'AWS']);
  });

  it('treats regex special characters in q literally', async () => {
    const { token } = await registerUser();
    await createSubscription(token, { name: 'C++ Build Tools' });
    await createSubscription(token, { name: 'Gamma (beta)' });
    await createSubscription(token, { name: 'Regular Tool' });

    const plus = await request(app).get(`${API}/subscriptions?q=${encodeURIComponent('c++')}`).set(authHeader(token));
    expect(plus.body.data.map((item) => item.name)).toEqual(['C++ Build Tools']);

    const parens = await request(app)
      .get(`${API}/subscriptions?q=${encodeURIComponent('(beta)')}`)
      .set(authHeader(token));
    expect(parens.body.data.map((item) => item.name)).toEqual(['Gamma (beta)']);

    const dotStar = await request(app).get(`${API}/subscriptions?q=${encodeURIComponent('.*')}`).set(authHeader(token));
    expect(dotStar.body.data).toEqual([]);
  });

  it('supports the documented sort options', async () => {
    const { token } = await registerUser();
    await seedList(token);

    const byName = await request(app).get(`${API}/subscriptions?sort=name`).set(authHeader(token));
    expect(byName.body.data.map((item) => item.name)).toEqual(['AWS', 'Figma', 'Slack']);

    const byNameDesc = await request(app).get(`${API}/subscriptions?sort=-name`).set(authHeader(token));
    expect(byNameDesc.body.data.map((item) => item.name)).toEqual(['Slack', 'Figma', 'AWS']);

    const byCostDesc = await request(app).get(`${API}/subscriptions?sort=-cost`).set(authHeader(token));
    expect(byCostDesc.body.data.map((item) => item.name)).toEqual(['AWS', 'Slack', 'Figma']);

    const renewalDesc = await request(app).get(`${API}/subscriptions?sort=-nextRenewalDate`).set(authHeader(token));
    expect(renewalDesc.body.data.map((item) => item.name)).toEqual(['AWS', 'Slack', 'Figma']);

    const oldest = await request(app).get(`${API}/subscriptions?sort=createdAt`).set(authHeader(token));
    expect(oldest.body.data.map((item) => item.name)).toEqual(['AWS', 'Figma', 'Slack']);

    const newest = await request(app).get(`${API}/subscriptions?sort=-createdAt`).set(authHeader(token));
    expect(newest.body.data.map((item) => item.name)).toEqual(['Slack', 'Figma', 'AWS']);
  });

  it('ignores empty optional filter values', async () => {
    const { token } = await registerUser();
    await seedList(token);

    const res = await request(app)
      .get(`${API}/subscriptions?category=&status=&q=&page=&limit=&sort=`)
      .set(authHeader(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3, totalPages: 1 });
  });

  const invalidQueries = [
    'limit=101',
    'limit=0',
    'page=0',
    'page=1001',
    'page=abc',
    'limit=1.5',
    'sort=monthlyCost',
    'category=Unknown',
    'status=deleted',
    ['q=' + 'x'.repeat(81)],
    'unknownParam=1',
  ];

  it.each(invalidQueries)('rejects invalid query "%s" with 400', async (query) => {
    const { token } = await registerUser();
    const res = await request(app).get(`${API}/subscriptions?${query}`).set(authHeader(token));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('isolates results per user', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    await seedList(userA.token);
    await createSubscription(userB.token, { name: 'Notion', category: 'Design' });

    const listA = await request(app).get(`${API}/subscriptions`).set(authHeader(userA.token));
    expect(listA.body.data.map((item) => item.name)).toEqual(['Figma', 'Slack', 'AWS']);

    const listB = await request(app).get(`${API}/subscriptions`).set(authHeader(userB.token));
    expect(listB.body.data.map((item) => item.name)).toEqual(['Notion']);
  });

  it('requires authentication', async () => {
    const res = await request(app).get(`${API}/subscriptions`);
    expect(res.status).toBe(401);
  });
});

describe('GET /subscriptions/:id', () => {
  it('returns 400 for a malformed id', async () => {
    const { token } = await registerUser();
    const res = await request(app).get(`${API}/subscriptions/not-an-id`).set(authHeader(token));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual({ field: 'id', message: 'Invalid id' });
  });

  it('returns 404 for a valid but missing id', async () => {
    const { token } = await registerUser();
    const missingId = new mongoose.Types.ObjectId().toString();
    const res = await request(app).get(`${API}/subscriptions/${missingId}`).set(authHeader(token));
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: 'NOT_FOUND', message: 'Subscription not found' });
  });

  it("returns 404 for another user's subscription (no existence leak)", async () => {
    const owner = await registerUser();
    const other = await registerUser();
    const { subscription } = await createSubscription(owner.token, { name: 'Secret Tool' });

    const res = await request(app)
      .get(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(other.token));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('requires authentication', async () => {
    const res = await request(app).get(`${API}/subscriptions/${new mongoose.Types.ObjectId()}`);
    expect(res.status).toBe(401);
  });
});

describe('PATCH /subscriptions/:id', () => {
  it('partially updates fields and recomputes monthlyCost', async () => {
    const { token } = await registerUser();
    const { subscription } = await createSubscription(token, {
      name: 'Figma',
      cost: 1200,
      billingCycle: 'yearly',
      vendor: 'Figma Inc',
      notes: 'Design seats',
    });

    const res = await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ cost: 2400 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      name: 'Figma',
      vendor: 'Figma Inc',
      notes: 'Design seats',
      cost: 2400,
      billingCycle: 'yearly',
      monthlyCost: 200,
    });
  });

  it('updates billing cycle, date-only renewal date and status', async () => {
    const { token } = await registerUser();
    const { subscription } = await createSubscription(token);
    const newDate = futureDate(40);

    const res = await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ billingCycle: 'quarterly', cost: 300, nextRenewalDate: newDate, status: 'paused', autoRenew: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      billingCycle: 'quarterly',
      cost: 300,
      monthlyCost: 100,
      nextRenewalDate: newDate,
      status: 'paused',
      autoRenew: false,
    });
  });

  it('clears optional text fields when sent as empty string or null', async () => {
    const { token } = await registerUser();
    const { subscription } = await createSubscription(token, { vendor: 'GitHub', owner: 'Priya', notes: 'Keep' });

    const res = await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token))
      .send({ vendor: '', owner: null, notes: '   ' });
    expect(res.status).toBe(200);
    expect(res.body.data.vendor).toBeNull();
    expect(res.body.data.owner).toBeNull();
    expect(res.body.data.notes).toBeNull();

    const fetched = await request(app)
      .get(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token));
    expect(fetched.body.data.vendor).toBeNull();
  });

  it('rejects empty updates, unknown fields and invalid values', async () => {
    const { token } = await registerUser();
    const { subscription } = await createSubscription(token);
    const url = `${API}/subscriptions/${subscription.id}`;

    const bodies = [
      [{}, 'body'],
      [{ unknownField: true }, null],
      [{ cost: -5 }, 'cost'],
      [{ status: 'deleted' }, 'status'],
      [{ nextRenewalDate: '2027-02-30' }, 'nextRenewalDate'],
      [{ category: 'Travel' }, 'category'],
      [{ seats: 2.5 }, 'seats'],
    ];
    for (const [body, field] of bodies) {
      const res = await request(app).patch(url).set(authHeader(token)).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      if (field) {
        expect(res.body.error.details.some((detail) => detail.field === field)).toBe(true);
      }
    }
  });

  it('returns 400 for malformed id and 404 for missing or foreign subscriptions', async () => {
    const owner = await registerUser();
    const other = await registerUser();
    const { subscription } = await createSubscription(owner.token);

    const malformed = await request(app).patch(`${API}/subscriptions/bad-id`).set(authHeader(owner.token)).send({ cost: 1 });
    expect(malformed.status).toBe(400);

    const missing = await request(app)
      .patch(`${API}/subscriptions/${new mongoose.Types.ObjectId()}`)
      .set(authHeader(owner.token))
      .send({ cost: 1 });
    expect(missing.status).toBe(404);

    const foreign = await request(app)
      .patch(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(other.token))
      .send({ cost: 1 });
    expect(foreign.status).toBe(404);

    // Ensure the owner's document was not modified by the foreign attempt.
    const fetched = await request(app)
      .get(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(owner.token));
    expect(fetched.body.data.cost).toBe(subscription.cost);
  });
});

describe('DELETE /subscriptions/:id', () => {
  it('deletes an owned subscription and returns 204 with no body', async () => {
    const { token } = await registerUser();
    const { subscription } = await createSubscription(token);

    const res = await request(app)
      .delete(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token));
    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    const fetched = await request(app)
      .get(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(token));
    expect(fetched.status).toBe(404);
  });

  it('returns 404 for a missing id, malformed id returns 400', async () => {
    const { token } = await registerUser();
    const missing = await request(app)
      .delete(`${API}/subscriptions/${new mongoose.Types.ObjectId()}`)
      .set(authHeader(token));
    expect(missing.status).toBe(404);

    const malformed = await request(app).delete(`${API}/subscriptions/nope`).set(authHeader(token));
    expect(malformed.status).toBe(400);
  });

  it("cannot delete another user's subscription", async () => {
    const owner = await registerUser();
    const other = await registerUser();
    const { subscription } = await createSubscription(owner.token);

    const res = await request(app)
      .delete(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(other.token));
    expect(res.status).toBe(404);

    const stillThere = await request(app)
      .get(`${API}/subscriptions/${subscription.id}`)
      .set(authHeader(owner.token));
    expect(stillThere.status).toBe(200);
  });

  it('requires authentication', async () => {
    const res = await request(app).delete(`${API}/subscriptions/${new mongoose.Types.ObjectId()}`);
    expect(res.status).toBe(401);
  });
});
