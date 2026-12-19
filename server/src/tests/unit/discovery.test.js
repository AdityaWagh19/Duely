const receipt = require('../../services/receipt.service');
const statement = require('../../services/statement.service');
const { matchService, detectPlan } = require('../../services/serviceCatalog');
const { encryptSecret, decryptSecret } = require('../../utils/secretBox');
const {
  parseGmailMessage,
  buildGmailQuery,
} = require('../../services/mailProviders');

const NOW = new Date('2026-12-19T10:00:00.000Z');

describe('receipt parsing helpers', () => {
  test('parseFlexibleDate understands ISO, day-first, month-first and month names', () => {
    expect(receipt.parseFlexibleDate('2027-01-05').toISOString()).toBe('2027-01-05T00:00:00.000Z');
    expect(receipt.parseFlexibleDate('05/01/2027', { numericOrder: 'dmy' }).toISOString()).toBe(
      '2027-01-05T00:00:00.000Z',
    );
    expect(receipt.parseFlexibleDate('01/05/2027', { numericOrder: 'mdy' }).toISOString()).toBe(
      '2027-01-05T00:00:00.000Z',
    );
    expect(receipt.parseFlexibleDate('25/12/2026', { ambiguityFallback: null }).toISOString()).toBe(
      '2026-12-25T00:00:00.000Z',
    );
    expect(receipt.parseFlexibleDate('03 Jan 2027').toISOString()).toBe('2027-01-03T00:00:00.000Z');
    expect(receipt.parseFlexibleDate('January 12, 2027').toISOString()).toBe('2027-01-12T00:00:00.000Z');
    expect(receipt.parseFlexibleDate('12/12/2026 10:30', { ambiguityFallback: null }).toISOString()).toBe(
      '2026-12-12T00:00:00.000Z',
    );
    expect(receipt.parseFlexibleDate('31 Feb 2027')).toBeNull();
    expect(receipt.parseFlexibleDate('05/06/2027', { ambiguityFallback: null })).toBeNull();
  });

  test('extractAmount prefers labeled totals and avoids tax and discount lines', () => {
    expect(receipt.extractAmount('Subtotal: $18.00\nTax: $2.00\nTotal: $20.00')).toEqual({
      amount: 20,
      currency: 'USD',
      raw: '$20.00',
    });
    expect(receipt.extractAmount('Discount -$5.00\nAmount charged: ₹1,299.00')).toMatchObject({
      amount: 1299,
      currency: 'INR',
    });
    expect(receipt.extractAmount('Plan price Rs. 1,499 per month').amount).toBe(1499);
    expect(receipt.extractAmount('Invoice total 649.00 INR')).toMatchObject({
      amount: 649,
      currency: 'INR',
    });
    expect(receipt.extractAmount('Total (incl. tax): €12.50').amount).toBe(12.5);
    expect(
      receipt.extractAmount('Pro plan $10.00\nSubtotal: $18.00\nTax: $2.00\nTotal incl. tax: $20.00'),
    ).toMatchObject({ amount: 20, currency: 'USD' });
    expect(
      receipt.extractAmount('Subtotal: $18.00\nTax total: $2.00\nTotal including tax: $20.00'),
    ).toMatchObject({ amount: 20, currency: 'USD' });
    expect(
      receipt.extractAmount('Pro plan $10.00\nTotal (including GST): $20.00'),
    ).toMatchObject({ amount: 20, currency: 'USD' });
    expect(receipt.extractAmount('Thanks for your email')).toBeNull();
    expect(receipt.extractAmount('Total: $0.00')).toBeNull();
  });

  test('extractBillingCycle picks the billed cycle and defaults to monthly', () => {
    expect(receipt.extractBillingCycle('Billed monthly')).toEqual({
      billingCycle: 'monthly',
      explicit: true,
    });
    expect(receipt.extractBillingCycle('$10/mo billed annually')).toEqual({
      billingCycle: 'yearly',
      explicit: true,
    });
    expect(receipt.extractBillingCycle('Save more with quarterly billing')).toEqual({
      billingCycle: 'quarterly',
      explicit: true,
    });
    expect(receipt.extractBillingCycle('Thanks for subscribing')).toEqual({
      billingCycle: 'monthly',
      explicit: false,
    });
  });

  test('classifies receipts from OpenAI, Anthropic and Figma with plan names', () => {
    const openai = receipt.parseReceiptEmail(
      {
        from: 'OpenAI <noreply@tm.openai.com>',
        fromEmail: 'noreply@tm.openai.com',
        subject: 'Your ChatGPT Plus receipt',
        text: [
          'Thanks for subscribing to ChatGPT Plus.',
          'Plan: ChatGPT Plus (Monthly)',
          'Amount charged: $20.00',
          'Next billing date: January 12, 2027',
        ].join('\n'),
        date: new Date('2026-12-12T08:00:00Z'),
      },
      { now: NOW },
    );
    expect(openai).toMatchObject({
      name: 'ChatGPT Plus',
      vendor: 'OpenAI',
      category: 'Other',
      cost: 20,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-12',
      detectedCurrency: 'USD',
      confidence: 'high',
      source: 'receipt',
    });

    const claude = receipt.parseReceiptEmail(
      {
        from: 'Anthropic <billing@anthropic.com>',
        fromEmail: 'billing@anthropic.com',
        subject: 'Your Claude Pro subscription receipt',
        text: 'Claude Pro monthly plan\nTotal: $20.00\nBilled monthly\nNext payment due: 2027-01-08',
        date: new Date('2026-12-08T08:00:00Z'),
      },
      { now: NOW },
    );
    expect(claude).toMatchObject({
      name: 'Claude Pro',
      vendor: 'Anthropic',
      cost: 20,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-08',
    });

    const figma = receipt.parseReceiptText(
      [
        'From: Figma <billing@figma.com>',
        'Subject: Your Figma Professional receipt',
        'Receipt',
        'Figma Professional plan',
        'Amount paid: ₹1,500.00',
        'Billing cycle: Monthly',
        'Next billing date: 03 Jan 2027',
      ].join('\n'),
      { now: NOW },
    );
    expect(figma).toMatchObject({
      name: 'Figma Professional',
      vendor: 'Figma',
      category: 'Design',
      cost: 1500,
      detectedCurrency: 'INR',
      nextRenewalDate: '2027-01-03',
      confidence: 'high',
    });
  });

  test('derives the next renewal from the email date when no date is stated', () => {
    const candidate = receipt.parseReceiptEmail(
      {
        from: 'GitHub <billing@github.com>',
        fromEmail: 'billing@github.com',
        subject: 'Your GitHub Team invoice',
        text: 'GitHub Team plan\nTotal: $16.00 per month\nThanks for being a subscriber.',
        date: new Date('2026-12-10T12:00:00Z'),
      },
      { now: NOW },
    );
    expect(candidate.nextRenewalDate).toBe('2027-01-10');
    expect(candidate.billingCycle).toBe('monthly');
  });

  test('rolls an explicit renewal date forward when the email is old', () => {
    const candidate = receipt.parseReceiptEmail(
      {
        from: 'Spotify <no-reply@spotify.com>',
        fromEmail: 'no-reply@spotify.com',
        subject: 'Your Spotify Premium receipt',
        text: 'Spotify Premium\nTotal: ₹119.00\nBilled monthly\nNext billing date: 15 August 2026',
        date: new Date('2026-08-15T08:00:00Z'),
      },
      { now: NOW },
    );
    expect(candidate.nextRenewalDate).toBe('2027-01-15');
  });

  test('rolls an explicit renewal date across multiple years without drifting', () => {
    const renewal = receipt.extractRenewalDate('Next billing date: 15 January 2024', {
      billingCycle: 'monthly',
      referenceDate: new Date('2024-01-15T00:00:00Z'),
      today: new Date('2026-12-19T00:00:00Z'),
    });
    expect(renewal.explicit).toBe(true);
    expect(renewal.date.toISOString()).toBe('2027-01-15T00:00:00.000Z');
  });

  test('extracts an unknown merchant from the subject when subscription signals exist', () => {
    const candidate = receipt.parseReceiptEmail(
      {
        from: 'billing@example.com',
        fromEmail: 'billing@example.com',
        subject: 'Receipt from Acme Cloud',
        text: 'Your Acme Cloud subscription renews monthly.\nAmount paid: $12.00\nNext billing date: 2027-01-04',
      },
      { now: NOW },
    );
    expect(candidate).toMatchObject({
      name: 'Acme Cloud',
      vendor: 'Acme Cloud',
      category: 'Cloud',
      cost: 12,
      nextRenewalDate: '2027-01-04',
      confidence: 'medium',
    });
  });

  test('ignores non-receipt emails and receipts without an amount', () => {
    expect(
      receipt.parseReceiptEmail(
        {
          from: 'OpenAI <news@openai.com>',
          subject: 'Introducing a new feature',
          text: 'Read about our latest product updates. No purchase required.',
        },
        { now: NOW },
      ),
    ).toBeNull();
    expect(
      receipt.parseReceiptEmail(
        {
          from: 'Acme <billing@acme.io>',
          subject: 'Your Acme Cloud subscription',
          text: 'Your subscription renews monthly. Thanks for subscribing.',
        },
        { now: NOW },
      ),
    ).toBeNull();
  });

  test('converts HTML-only receipts to text', () => {
    const candidate = receipt.parseReceiptEmail(
      {
        from: 'Figma <billing@figma.com>',
        fromEmail: 'billing@figma.com',
        subject: 'Your Figma receipt',
        html: '<html><body><p>Figma Professional plan</p><p>Amount paid: $15.00</p><p>Billed monthly</p><p>Next billing date: 2027-01-09</p></body></html>',
      },
      { now: NOW },
    );
    expect(candidate).toMatchObject({
      name: 'Figma Professional',
      cost: 15,
      nextRenewalDate: '2027-01-09',
    });
  });

  test('dedupeCandidates keeps explicit dates and the most recent receipt', () => {
    const first = receipt.parseReceiptEmail(
      {
        from: 'Netflix <info@netflix.com>',
        fromEmail: 'info@netflix.com',
        subject: 'Your Netflix receipt',
        text: 'Netflix Standard\nTotal: ₹649.00\nBilled monthly\nNext billing date: 05 November 2026',
        date: new Date('2026-11-05T08:00:00Z'),
      },
      { now: NOW },
    );
    const second = receipt.parseReceiptEmail(
      {
        from: 'Netflix <info@netflix.com>',
        fromEmail: 'info@netflix.com',
        subject: 'Your Netflix receipt',
        text: 'Netflix Standard\nTotal: ₹649.00\nBilled monthly',
        date: new Date('2026-12-05T08:00:00Z'),
      },
      { now: NOW },
    );
    const merged = receipt.dedupeCandidates([first, second]);
    expect(merged).toHaveLength(1);
    expect(merged[0].name).toBe('Netflix Standard');
    expect(merged[0].cost).toBe(649);
    expect(merged[0]._matchKey).toBeUndefined();
  });

  test('parseEmlReceipt parses a MIME email buffer', async () => {
    const body = [
      'Plan: ChatGPT Plus',
      'Amount charged: $20.00',
      'Billing cycle: Monthly',
      'Next billing date: January 12, 2027',
    ].join('\n');
    const eml = [
      'From: OpenAI <noreply@tm.openai.com>',
      'To: user@example.com',
      'Subject: Your ChatGPT Plus receipt',
      'Date: Sat, 12 Dec 2026 08:00:00 +0000',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="utf-8"',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(body, 'utf8').toString('base64'),
    ].join('\r\n');
    const candidate = await receipt.parseEmlReceipt(Buffer.from(eml, 'utf8'), { now: NOW });
    expect(candidate).toMatchObject({
      name: 'ChatGPT Plus',
      cost: 20,
      nextRenewalDate: '2027-01-12',
      confidence: 'high',
    });
  });

  test('service catalog matches domains and plan words', () => {
    const figma = matchService({
      from: 'Figma',
      fromEmail: 'billing@figma.com',
      subject: 'Your receipt',
      text: 'Figma Professional plan',
    });
    expect(figma).toMatchObject({ key: 'figma', category: 'Design' });
    expect(detectPlan('Figma Professional plan', figma)).toBe('Professional');
    expect(detectPlan('Figma receipt', figma)).toBeNull();
  });
});

describe('statement analysis', () => {
  const buildStatement = (rows) =>
    Buffer.from(
      [
        'HDFC Bank Account Statement',
        'Account Number,XXXX1234',
        '',
        'Date,Narration,Debit,Credit',
        ...rows,
      ].join('\n'),
      'utf8',
    );

  test('detects monthly, quarterly and yearly charges and ignores noise', () => {
    const buffer = buildStatement([
      '01/10/2026,UPI/111111111/NETFLIX/PAYMENT,649.00,',
      '01/11/2026,UPI/222222222/NETFLIX/PAYMENT,649.00,',
      '01/12/2026,UPI/333333333/NETFLIX/PAYMENT,649.00,',
      '05/09/2026,POS 4059 FIGMA*PROFESSIONAL,4230.00,',
      '05/12/2026,POS 4059 FIGMA*PROFESSIONAL,4230.00,',
      '15/12/2025,GITHUB INC,4000.00,',
      '15/12/2026,GITHUB INC,4000.00,',
      '10/11/2026,BigBasket Groceries,2340.00,',
      '12/11/2026,BigBasket Groceries,1890.00,',
      '03/10/2026,BESCOM Electricity,1820.00,',
      '03/11/2026,BESCOM Electricity,2140.00,',
      '03/12/2026,BESCOM Electricity,1950.00,',
      '28/11/2026,Salary Credit,,50000.00',
      '01/11/2026,AMAZON WEB SERVICES,2000.00,',
      '01/12/2026,AMAZON WEB SERVICES,2000.00,',
    ]);
    const result = statement.analyzeStatement(buffer, { now: NOW });
    const byName = Object.fromEntries(result.candidates.map((item) => [item.name, item]));

    expect(result.transactionsScanned).toBe(14);
    expect(Object.keys(byName).sort()).toEqual([
      'Amazon Web Services',
      'Figma',
      'GitHub',
      'Netflix',
    ]);
    expect(byName.Netflix).toMatchObject({
      category: 'Other',
      cost: 649,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-01',
      confidence: 'high',
      source: 'statement',
    });
    expect(byName.Figma).toMatchObject({
      category: 'Design',
      cost: 4230,
      billingCycle: 'quarterly',
      nextRenewalDate: '2027-03-05',
      confidence: 'medium',
    });
    expect(byName.GitHub).toMatchObject({
      category: 'Dev Tools',
      cost: 4000,
      billingCycle: 'yearly',
      nextRenewalDate: '2027-12-15',
      confidence: 'medium',
    });
    expect(byName.GitHub.evidence).toBe('2 payments found, last on 2026-12-15');
    expect(byName['Amazon Web Services'].nextRenewalDate).toBe('2027-01-01');
  });

  test('detects a price increase using the most recent consistent cluster', () => {
    const buffer = buildStatement([
      '01/09/2026,ACME CLOUD SUBSCRIPTION,500.00,',
      '01/10/2026,ACME CLOUD SUBSCRIPTION,500.00,',
      '01/11/2026,ACME CLOUD SUBSCRIPTION,800.00,',
      '01/12/2026,ACME CLOUD SUBSCRIPTION,800.00,',
    ]);
    const result = statement.analyzeStatement(buffer, { now: NOW });
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]).toMatchObject({
      name: 'Acme Cloud',
      cost: 800,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-01',
    });
  });

  test('keeps the newest consistent cluster when prices change over time', () => {
    const found = statement.findRecurringCluster(
      [
        { date: new Date('2026-07-01T00:00:00Z'), amount: 500 },
        { date: new Date('2026-08-01T00:00:00Z'), amount: 500 },
        { date: new Date('2026-09-01T00:00:00Z'), amount: 500 },
        { date: new Date('2026-10-01T00:00:00Z'), amount: 800 },
        { date: new Date('2026-11-01T00:00:00Z'), amount: 800 },
        { date: new Date('2026-12-01T00:00:00Z'), amount: 800 },
      ],
      NOW,
    );
    expect(found.cycle.billingCycle).toBe('monthly');
    expect(found.cluster).toHaveLength(3);
    expect(found.cluster.every((tx) => tx.amount === 800)).toBe(true);
    expect(found.latest.amount).toBe(800);
    expect(found.nextDate.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  test('supports semicolon files, signed amounts, type columns and alternate headers', () => {
    const semi = Buffer.from(
      'Txn Date;Description;Amount (INR)\n01/11/2026;NETFLIX.COM 4059;649.00\n01/12/2026;NETFLIX.COM 4059;649.00\n',
      'utf8',
    );
    const semiResult = statement.analyzeStatement(semi, { now: NOW });
    expect(semiResult.candidates).toHaveLength(1);
    expect(semiResult.candidates[0]).toMatchObject({ name: 'Netflix', cost: 649 });

    const typed = Buffer.from(
      [
        'Transaction Date,Merchant,Amount,Type',
        '2026-11-02,Acme Design Tools,1200.00,Debit',
        '2026-12-02,Acme Design Tools,1200.00,Debit',
        '2026-12-05,Acme Design Tools,-1200.00,Credit',
      ].join('\n'),
      'utf8',
    );
    const typedResult = statement.analyzeStatement(typed, { now: NOW });
    expect(typedResult.candidates).toHaveLength(1);
    expect(typedResult.candidates[0]).toMatchObject({
      name: 'Acme Design Tools',
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-02',
    });
  });

  test('honours the date format option for ambiguous numeric dates', () => {
    expect(statement.parseDateCell('05/12/2026', 'dmy').toISOString()).toBe('2026-12-05T00:00:00.000Z');
    expect(statement.parseDateCell('05/12/2026', 'mdy').toISOString()).toBe('2026-05-12T00:00:00.000Z');
    expect(statement.parseDateCell('12/25/2026', 'auto').toISOString()).toBe('2026-12-25T00:00:00.000Z');
    expect(statement.parseDateCell('25/12/2026', 'auto').toISOString()).toBe('2026-12-25T00:00:00.000Z');
  });

  test('normalizes merchant narrations', () => {
    expect(statement.normalizeMerchant('UPI/123456789/SLACK/PAYMENT')).toMatchObject({
      key: 'slack',
      name: 'Slack',
      category: 'Communication',
    });
    expect(statement.normalizeMerchant('POS 4059 FIGMA*PROFESSIONAL')).toMatchObject({
      key: 'figma',
      name: 'Figma',
    });
    expect(statement.normalizeMerchant('NEFT/ACME STUDIO LLP/INV')).toMatchObject({
      name: 'Acme Studio',
    });
    expect(statement.normalizeMerchant('ONLINE PAYMENT SOLUTIONS SUBSCRIPTION')).toMatchObject({
      name: 'Solutions',
    });
    expect(statement.normalizeMerchant('ONLINE PAYMENT')).toMatchObject({
      name: 'Online Payment',
    });
    expect(statement.normalizeMerchant('UPI/PAYMENT/ONLINE/CARD').name).not.toBe('Unknown merchant');
  });

  test('rejects files without usable columns or transactions', () => {
    expect(() => statement.analyzeStatement(Buffer.from(''), { now: NOW })).toThrow(
      /empty/i,
    );
    expect(() =>
      statement.analyzeStatement(Buffer.from('hello,world\n1,2\n'), { now: NOW }),
    ).toThrow(/Could not find date, description and amount columns/);
    expect(() =>
      statement.analyzeStatement(
        Buffer.from('Date,Description,Debit,Credit\nnot-a-date,Netflix,100,\n', 'utf8'),
        { now: NOW },
      ),
    ).toThrow(/No transactions with a valid date and amount/);
  });

  test('requires at least two charges before suggesting a subscription', () => {
    const buffer = buildStatement(['01/12/2026,ONE TIME SHOP,999.00,']);
    const single = statement.analyzeStatement(buffer, { now: NOW });
    expect(single.transactionsScanned).toBe(1);
    expect(single.candidates).toEqual([]);

    const oneMerchant = buildStatement([
      '01/10/2026,ONE TIME SHOP,999.00,',
      '01/12/2026,ONE TIME SHOP,1999.00,',
    ]);
    expect(statement.analyzeStatement(oneMerchant, { now: NOW }).candidates).toEqual([]);
  });
});

describe('secretBox and mailbox helpers', () => {
  test('encrypts and decrypts secrets with AES-256-GCM and detects tampering', () => {
    const payload = encryptSecret('refresh-token-123', 'test-secret');
    expect(payload).not.toContain('refresh-token-123');
    expect(payload.startsWith('v1:')).toBe(true);
    expect(decryptSecret(payload, 'test-secret')).toBe('refresh-token-123');
    expect(() => decryptSecret(payload, 'other-secret')).toThrow();
    const parts = payload.split(':');
    parts[3] = `${parts[3].slice(0, -2)}AA`;
    expect(() => decryptSecret(parts.join(':'), 'test-secret')).toThrow();
    expect(() => encryptSecret('', 'test-secret')).toThrow();
  });

  test('parseGmailMessage decodes headers and base64url body parts', () => {
    const body = Buffer.from('Plan: ChatGPT Plus\nAmount charged: $20.00\nBilled monthly', 'utf8').toString(
      'base64url',
    );
    const email = parseGmailMessage({
      internalDate: '1797033600000',
      payload: {
        mimeType: 'multipart/alternative',
        headers: [
          { name: 'From', value: 'OpenAI <noreply@tm.openai.com>' },
          { name: 'Subject', value: 'Your ChatGPT Plus receipt' },
          { name: 'Date', value: 'Sat, 12 Dec 2026 08:00:00 +0000' },
        ],
        parts: [
          {
            mimeType: 'text/plain',
            body: { data: body },
          },
        ],
      },
    });
    expect(email).toMatchObject({
      fromEmail: 'noreply@tm.openai.com',
      subject: 'Your ChatGPT Plus receipt',
    });
    expect(email.text).toContain('Amount charged: $20.00');
    expect(email.date.toISOString()).toBe('2026-12-12T08:00:00.000Z');
  });

  test('mail search queries target receipts or one service', () => {
    const figma = { key: 'figma', name: 'Figma', aliases: ['figma'], domains: ['figma.com'] };
    const query = buildGmailQuery(figma);
    expect(query).toContain('from:(figma.com)');
    expect(query).toContain('subject:("figma")');
    expect(query).toContain('newer_than:18m');
    expect(buildGmailQuery(null)).toContain('subject:(receipt');
  });
});
