const mongoose = require('mongoose');
const { parse } = require('csv-parse/sync');
const Subscription = require('../../models/Subscription');
const Notification = require('../../models/Notification');
const { connectTestDb, clearTestDb, disconnectTestDb } = require('../helpers/testDb');
const {
  app,
  request,
  registerUser,
  authHeader,
  createSubscription,
  futureDate,
} = require('../helpers/api');
const {
  parseDateOnly,
  formatDateOnly,
  startOfUTCDay,
  addDaysUTC,
  addMonthsUTC,
  todayStringUTC,
} = require('../../utils/dates');
const { CATEGORIES, CSV_COLUMNS } = require('../../utils/constants');

const API = '/api/v1';
const HEADER = CSV_COLUMNS.join(',');

beforeAll(connectTestDb);
afterAll(disconnectTestDb);
beforeEach(clearTestDb);

function uploadCsv(
  token,
  content,
  { filename = 'subscriptions.csv', contentType = 'text/csv', field = 'file' } = {},
) {
  const buffer = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
  return request(app)
    .post(`${API}/import/csv`)
    .set(authHeader(token))
    .attach(field, buffer, { filename, contentType });
}

function fetchExport(token) {
  return request(app)
    .get(`${API}/export/csv`)
    .set(authHeader(token))
    .buffer(true)
    .parse((res, callback) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => callback(null, Buffer.concat(chunks)));
    });
}

function exportText(res) {
  return res.body.toString('utf8');
}

function exportRows(res) {
  return parse(exportText(res), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
  });
}

describe('CSV endpoint authentication', () => {
  it('requires authentication for import and export', async () => {
    const importRes = await request(app)
      .post(`${API}/import/csv`)
      .attach('file', Buffer.from(`${HEADER}\nAcme,,Cloud,100,monthly,2027-01-01,,,,,`), {
        filename: 'subscriptions.csv',
        contentType: 'text/csv',
      });
    expect(importRes.status).toBe(401);
    expect(importRes.body.error.code).toBe('UNAUTHORIZED');

    const exportRes = await request(app).get(`${API}/export/csv`);
    expect(exportRes.status).toBe(401);
    expect(exportRes.body.error.code).toBe('UNAUTHORIZED');
  });
});

describe('POST /import/csv', () => {
  it('imports valid rows with free column order, mixed-case headers, BOM and defaults', async () => {
    const { token } = await registerUser();
    const renewalOne = futureDate(20);
    const renewalTwo = futureDate(10);
    const reorderedHeader =
      '\uFEFF Notes , NAME , Extra , cost , Category , BillingCycle , NextRenewalDate , seats , AutoRenew , Status , Owner , Vendor ';
    const rows = [
      [
        ' Team plan ',
        ' Figma Org ',
        ' ignored ',
        ' 1200.50 ',
        ' design ',
        ' Quarterly ',
        ` ${renewalOne} `,
        ' 5 ',
        ' yes ',
        ' ACTIVE ',
        ' Priya ',
        ' Figma ',
      ].join(','),
      ['', 'Slack', '', '50', 'communication', 'monthly', renewalTwo, '', '', '', '', ''].join(','),
    ];
    const res = await uploadCsv(token, `${reorderedHeader}\n${rows.join('\n')}\n`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: { totalRows: 2, imported: 2, failed: [] },
    });

    const listRes = await request(app)
      .get(`${API}/subscriptions?limit=100&sort=name`)
      .set(authHeader(token));
    expect(listRes.status).toBe(200);
    expect(listRes.body.meta.total).toBe(2);
    const [figma, slack] = listRes.body.data;
    expect(figma).toMatchObject({
      name: 'Figma Org',
      vendor: 'Figma',
      category: 'Design',
      cost: 1200.5,
      billingCycle: 'quarterly',
      monthlyCost: 400.17,
      nextRenewalDate: renewalOne,
      seats: 5,
      autoRenew: true,
      status: 'active',
      owner: 'Priya',
      notes: 'Team plan',
    });
    expect(slack).toMatchObject({
      name: 'Slack',
      vendor: null,
      category: 'Communication',
      cost: 50,
      billingCycle: 'monthly',
      monthlyCost: 50,
      nextRenewalDate: renewalTwo,
      seats: 1,
      autoRenew: true,
      status: 'active',
      owner: null,
      notes: null,
    });

    const summary = await request(app)
      .get(`${API}/analytics/summary`)
      .set(authHeader(token));
    expect(summary.status).toBe(200);
    expect(summary.body.data).toEqual({
      monthlyTotal: 450.17,
      yearlyProjection: 5402,
      activeCount: 2,
    });
  });

  it('inserts valid rows and reports failed rows with exact row numbers and errors', async () => {
    const { token } = await registerUser();
    const csv = [
      HEADER,
      `Figma,Figma,Design,1200,quarterly,${futureDate(30)},5,true,active,Priya,Team`,
      'Bad Category,,Travel,100,monthly,2027-01-01,,,,,',
      `GitHub,GitHub,Dev Tools,400,monthly,${futureDate(20)},,,,,`,
      ',,Bogus,-5,weekly,2027-02-30,0,maybe,nope,,',
      'one,two,three',
    ].join('\n');

    const res = await uploadCsv(token, csv);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        totalRows: 5,
        imported: 2,
        failed: [
          {
            row: 3,
            errors: [`category: must be one of: ${CATEGORIES.join(', ')}`],
          },
          {
            row: 5,
            errors: [
              'name: is required',
              'category: must be one of: Cloud, Dev Tools, Design, Communication, Marketing, Analytics, Security, Other',
              'cost: must be a number greater than or equal to 0',
              'billingCycle: must be one of monthly, quarterly, yearly',
              'nextRenewalDate: must be a valid date in YYYY-MM-DD format',
              'seats: must be a whole number from 1 to 10,000',
              'autoRenew: must be true or false',
              'status: must be one of active, paused, cancelled',
            ],
          },
          { row: 6, errors: ['expected 11 columns, found 3'] },
        ],
      },
    });

    const list = await request(app)
      .get(`${API}/subscriptions?limit=100&sort=name`)
      .set(authHeader(token));
    expect(list.body.meta.total).toBe(2);
    expect(list.body.data.map((item) => item.name)).toEqual(['Figma', 'GitHub']);
  });

  it('returns a 200 report with zero imported when every row is invalid', async () => {
    const { token } = await registerUser();
    const csv = [
      HEADER,
      'Acme,,Unknown,100,monthly,2027-01-01,,,,,',
      'Beta,,Cloud,-10,monthly,2027-01-01,,,,,',
    ].join('\n');

    const res = await uploadCsv(token, csv);
    expect(res.status).toBe(200);
    expect(res.body.data.totalRows).toBe(2);
    expect(res.body.data.imported).toBe(0);
    expect(res.body.data.failed.map((item) => item.row)).toEqual([2, 3]);

    const list = await request(app)
      .get(`${API}/subscriptions`)
      .set(authHeader(token));
    expect(list.body.meta.total).toBe(0);
  });

  it('rejects whole-file problems with 400 VALIDATION_ERROR and inserts nothing', async () => {
    const tooManyRows = [
      HEADER,
      ...Array.from(
        { length: 501 },
        (_, index) => `Tool ${index + 1},,Cloud,100,monthly,${futureDate(10)},,,,,`,
      ),
    ].join('\n');

    const cases = [
      ['', 'CSV file is empty'],
      ['\uFEFF  \r\n ', 'CSV file is empty'],
      [`${HEADER}\n`, 'no data rows'],
      ['name,category\nAcme,Cloud', 'missing required columns'],
      [`${HEADER},NAME\nAcme,,Cloud,1,monthly,2027-01-01,,,,,x`, 'Duplicate CSV header: name'],
      [`${HEADER}\n"Acme,,Cloud,1,monthly,2027-01-01,,,,,`, 'Malformed CSV file'],
      [tooManyRows, 'at most 500'],
    ];

    for (const [content, expectedMessage] of cases) {
      const { token } = await registerUser();
      const res = await uploadCsv(token, content);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.message).toContain(expectedMessage);
    }

    expect(await Subscription.countDocuments()).toBe(0);
  });

  it('rejects missing files, wrong extensions, wrong MIME types and unexpected field names', async () => {
    const { token } = await registerUser();
    const validCsv = `${HEADER}\nAcme,,Cloud,100,monthly,${futureDate(10)},,,,,`;

    const missing = await request(app)
      .post(`${API}/import/csv`)
      .set(authHeader(token))
      .field('note', 'no file');
    expect(missing.status).toBe(400);
    expect(missing.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'CSV file is required',
    });

    const wrongExtension = await uploadCsv(token, validCsv, {
      filename: 'subscriptions.txt',
      contentType: 'text/plain',
    });
    expect(wrongExtension.status).toBe(400);
    expect(wrongExtension.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Only .csv files are accepted',
    });

    const wrongMime = await uploadCsv(token, validCsv, {
      filename: 'subscriptions.csv',
      contentType: 'application/pdf',
    });
    expect(wrongMime.status).toBe(400);
    expect(wrongMime.body.error).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'File must have a CSV-compatible content type',
    });

    const wrongField = await uploadCsv(token, validCsv, { field: 'csv' });
    expect(wrongField.status).toBe(400);
    expect(wrongField.body.error.code).toBe('VALIDATION_ERROR');
    expect(wrongField.body.error.message).toMatch(/File upload error/);

    expect(await Subscription.countDocuments()).toBe(0);
  });

  it('accepts uppercase .csv extensions and common CSV MIME types', async () => {
    const { token } = await registerUser();
    const csv = `${HEADER}\nAcme,,Cloud,100,monthly,${futureDate(10)},,,,,`;
    const res = await uploadCsv(token, csv, {
      filename: 'SUBSCRIPTIONS.CSV',
      contentType: 'application/vnd.ms-excel',
    });
    expect(res.status).toBe(200);
    expect(res.body.data.imported).toBe(1);
  });

  it('rejects files larger than 1 MB with 413 PAYLOAD_TOO_LARGE', async () => {
    const { token } = await registerUser();
    const huge = Buffer.alloc(1024 * 1024 + 1, 0x61);
    const res = await uploadCsv(token, huge, { filename: 'huge.csv', contentType: 'text/csv' });
    expect(res.status).toBe(413);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.error.message).toContain('1 MB');
  });

  it('forces a renewal refresh after import: rolls past auto-renew, cancels past non-renewing and creates alerts', async () => {
    const { token, user } = await registerUser();
    const today = startOfUTCDay();
    const pastTenDays = formatDateOnly(addDaysUTC(today, -10));
    const yesterday = formatDateOnly(addDaysUTC(today, -1));
    const soon = futureDate(2);
    const csv = [
      HEADER,
      `Rolling,,Cloud,100,monthly,${pastTenDays},1,true,active,,`,
      `Ending,,Other,50,monthly,${yesterday},1,false,active,,`,
      `Incoming,,Security,300,monthly,${soon},1,true,active,,`,
    ].join('\n');

    const res = await uploadCsv(token, csv);
    expect(res.status).toBe(200);
    expect(res.body.data.imported).toBe(3);

    // GET /subscriptions does not trigger the lazy refresh, so the rolled date
    // proves the import itself forced a refresh.
    const list = await request(app)
      .get(`${API}/subscriptions?limit=100`)
      .set(authHeader(token));
    const byName = new Map(list.body.data.map((item) => [item.name, item]));
    expect(byName.get('Rolling').nextRenewalDate).toBe(
      formatDateOnly(addMonthsUTC(parseDateOnly(pastTenDays), 1)),
    );
    expect(byName.get('Rolling').status).toBe('active');
    expect(byName.get('Ending').status).toBe('cancelled');
    expect(byName.get('Ending').nextRenewalDate).toBe(yesterday);

    const notifications = await Notification.find({ userId: user.id }).lean();
    expect(notifications).toHaveLength(1);
    expect(notifications[0].message).toBe('Incoming renews in 2 days');
    expect(notifications[0].subscriptionId.toString()).toBe(byName.get('Incoming').id);
  });
});

describe('GET /export/csv', () => {
  it('returns a BOM-prefixed header-only CSV for an empty account', async () => {
    const { token } = await registerUser();
    const res = await fetchExport(token);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv;\s*charset=utf-8/i);
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="duely-subscriptions-${todayStringUTC()}.csv"`,
    );
    expect(Array.from(res.body.subarray(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(exportText(res)).toBe(`\uFEFF${HEADER}\n`);
  });

  it('exports all subscriptions oldest-first and escapes formula-leading cells', async () => {
    const { token, user } = await registerUser();
    const { token: otherToken } = await registerUser();
    const userId = new mongoose.Types.ObjectId(user.id);
    const newer = parseDateOnly(futureDate(30));
    const older = parseDateOnly(futureDate(40));

    await Subscription.collection.insertMany([
      {
        userId,
        name: 'Zeta, Inc',
        vendor: null,
        category: 'Cloud',
        cost: 120,
        billingCycle: 'monthly',
        nextRenewalDate: newer,
        seats: 2,
        autoRenew: true,
        status: 'active',
        owner: null,
        notes: null,
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      {
        userId,
        name: '=HYPERLINK("http://evil.test","x")',
        vendor: '+Vendor',
        category: 'Dev Tools',
        cost: 300.5,
        billingCycle: 'quarterly',
        nextRenewalDate: older,
        seats: 1,
        autoRenew: false,
        status: 'paused',
        owner: '@Owner',
        notes: '-Note',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const res = await fetchExport(token);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/csv;\s*charset=utf-8/i);
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="duely-subscriptions-${todayStringUTC()}.csv"`,
    );
    const text = exportText(res);
    expect(text.startsWith(`\uFEFF${HEADER}\n`)).toBe(true);
    expect(text).toContain('"Zeta, Inc"');

    const rows = exportRows(res);
    expect(rows).toEqual([
      {
        name: '\'=HYPERLINK("http://evil.test","x")',
        vendor: "'+Vendor",
        category: 'Dev Tools',
        cost: '300.5',
        billingCycle: 'quarterly',
        nextRenewalDate: formatDateOnly(older),
        seats: '1',
        autoRenew: 'false',
        status: 'paused',
        owner: "'@Owner",
        notes: "'-Note",
      },
      {
        name: 'Zeta, Inc',
        vendor: '',
        category: 'Cloud',
        cost: '120',
        billingCycle: 'monthly',
        nextRenewalDate: formatDateOnly(newer),
        seats: '2',
        autoRenew: 'true',
        status: 'active',
        owner: '',
        notes: '',
      },
    ]);

    // Another user's export stays empty and isolated.
    const otherExport = await fetchExport(otherToken);
    expect(exportRows(otherExport)).toEqual([]);
  });

  it('round-trips an exported file through import without data loss', async () => {
    const { token: sourceToken } = await registerUser();
    const { token: targetToken } = await registerUser();

    const sourcePayloads = [
      {
        name: 'Figma Org',
        vendor: 'Figma',
        category: 'Design',
        cost: 1200.5,
        billingCycle: 'quarterly',
        nextRenewalDate: futureDate(25),
        seats: 5,
        autoRenew: true,
        status: 'active',
        owner: 'Priya',
        notes: 'Team, "design"\nSecond line',
      },
      {
        name: 'Legacy CRM',
        vendor: null,
        category: 'Other',
        cost: 0,
        billingCycle: 'yearly',
        nextRenewalDate: futureDate(60),
        seats: 2,
        autoRenew: false,
        status: 'paused',
        owner: null,
        notes: null,
      },
      {
        name: 'GitHub Team',
        vendor: 'GitHub',
        category: 'Dev Tools',
        cost: 4200,
        billingCycle: 'monthly',
        nextRenewalDate: futureDate(15),
        seats: 10,
        autoRenew: true,
        status: 'active',
        owner: 'Aditya',
        notes: 'Line with, comma',
      },
      {
        name: 'Tiny Metering',
        vendor: null,
        category: 'Analytics',
        cost: 0.0000001,
        billingCycle: 'monthly',
        nextRenewalDate: futureDate(35),
        seats: 1,
        autoRenew: true,
        status: 'active',
        owner: null,
        notes: null,
      },
    ];
    for (const payload of sourcePayloads) {
      await createSubscription(sourceToken, payload);
    }

    const exported = await fetchExport(sourceToken);
    expect(exported.status).toBe(200);

    const importRes = await uploadCsv(targetToken, exported.body, {
      filename: 'duely-subscriptions.csv',
    });
    expect(importRes.status).toBe(200);
    expect(importRes.body.data).toEqual({
      totalRows: 4,
      imported: 4,
      failed: [],
    });

    const [sourceList, targetList] = await Promise.all([
      request(app)
        .get(`${API}/subscriptions?limit=100&sort=name`)
        .set(authHeader(sourceToken)),
      request(app)
        .get(`${API}/subscriptions?limit=100&sort=name`)
        .set(authHeader(targetToken)),
    ]);
    const strip = (item) => {
      const { id, createdAt, updatedAt, ...rest } = item;
      return rest;
    };
    expect(targetList.body.data.map(strip)).toEqual(sourceList.body.data.map(strip));
    expect(targetList.body.meta.total).toBe(4);
  });
});
