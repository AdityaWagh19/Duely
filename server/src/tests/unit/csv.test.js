const { parse } = require('csv-parse/sync');
const {
  parseImportCsv,
  buildExportCsv,
  sanitizeTextCell,
} = require('../../services/csv.service');
const { parseDateOnly, formatDateOnly } = require('../../utils/dates');
const { CSV_COLUMNS, MAX_CSV_ROWS, CATEGORIES } = require('../../utils/constants');

const HEADER = 'name,vendor,category,cost,billingCycle,nextRenewalDate,seats,autoRenew,status,owner,notes';

function expectBadRequest(fn, messagePart) {
  let thrown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeDefined();
  expect(thrown.isOperational).toBe(true);
  expect(thrown.statusCode).toBe(400);
  expect(thrown.code).toBe('VALIDATION_ERROR');
  if (messagePart) expect(thrown.message).toContain(messagePart);
}

describe('parseImportCsv – valid rows', () => {
  it('parses canonical rows, trims text, canonicalizes enums and applies defaults', () => {
    const csv = [
      HEADER,
      '  Figma Org  ,  Figma  ,design, 1200.50 ,quarterly,2027-03-15, 5 ,yes, ACTIVE , Priya , Team plan ',
      'Slack,,COMMUNICATION,50,monthly,2027-01-01,,,,,',
      'Legacy App,Vendor,cloud,0,YEARLY,2027-06-01,10,false,paused,Owner,Cancelled later',
      'Ticketing,,Other,999.999,quarterly,2027-12-31,,No,CANCELLED,,',
    ].join('\n');

    const result = parseImportCsv(Buffer.from(csv));
    expect(result.totalRows).toBe(4);
    expect(result.failed).toEqual([]);
    expect(result.validRows).toEqual([
      {
        name: 'Figma Org',
        vendor: 'Figma',
        category: 'Design',
        cost: 1200.5,
        billingCycle: 'quarterly',
        nextRenewalDate: parseDateOnly('2027-03-15'),
        seats: 5,
        autoRenew: true,
        status: 'active',
        owner: 'Priya',
        notes: 'Team plan',
      },
      {
        name: 'Slack',
        vendor: null,
        category: 'Communication',
        cost: 50,
        billingCycle: 'monthly',
        nextRenewalDate: parseDateOnly('2027-01-01'),
        seats: 1,
        autoRenew: true,
        status: 'active',
        owner: null,
        notes: null,
      },
      {
        name: 'Legacy App',
        vendor: 'Vendor',
        category: 'Cloud',
        cost: 0,
        billingCycle: 'yearly',
        nextRenewalDate: parseDateOnly('2027-06-01'),
        seats: 10,
        autoRenew: false,
        status: 'paused',
        owner: 'Owner',
        notes: 'Cancelled later',
      },
      {
        name: 'Ticketing',
        vendor: null,
        category: 'Other',
        cost: 999.999,
        billingCycle: 'quarterly',
        nextRenewalDate: parseDateOnly('2027-12-31'),
        seats: 1,
        autoRenew: false,
        status: 'cancelled',
        owner: null,
        notes: null,
      },
    ]);
  });

  it.each([
    ['true', true],
    ['TRUE', true],
    ['yes', true],
    ['1', true],
    ['false', false],
    ['no', false],
    ['0', false],
  ])('parses autoRenew %s as %s', (cell, expected) => {
    const row = `Acme,,Cloud,100,monthly,2027-02-01,1,${cell},active,,`;
    const { validRows, failed } = parseImportCsv(`${HEADER}\n${row}`);
    expect(failed).toEqual([]);
    expect(validRows[0].autoRenew).toBe(expected);
  });

  it('accepts BOM, CRLF, reordered headers, mixed-case headers and ignores unknown columns', () => {
    const csv = [
      '\uFEFF Notes , NAME , Extra , category , cost , billingCycle , nextRenewalDate , seats , autoRenew , status , owner , vendor ',
      '"Line 1\nLine 2",  Acme  ,ignored,  dEv ToOlS ,42.5,Monthly,2027-04-01,3,no,ACTIVE, ,Acme Inc',
    ].join('\r\n');

    const result = parseImportCsv(Buffer.from(csv, 'utf8'));
    expect(result.failed).toEqual([]);
    expect(result.validRows).toHaveLength(1);
    expect(result.validRows[0]).toEqual({
      name: 'Acme',
      vendor: 'Acme Inc',
      category: 'Dev Tools',
      cost: 42.5,
      billingCycle: 'monthly',
      nextRenewalDate: parseDateOnly('2027-04-01'),
      seats: 3,
      autoRenew: false,
      status: 'active',
      owner: null,
      notes: 'Line 1\nLine 2',
    });
  });

  it('accepts optional columns being omitted entirely', () => {
    const csv = [
      'nextRenewalDate,cost,billingCycle,category,name',
      '2027-05-01,100,monthly,Cloud,Minimal',
    ].join('\n');
    const { validRows, failed } = parseImportCsv(csv);
    expect(failed).toEqual([]);
    expect(validRows[0]).toMatchObject({
      name: 'Minimal',
      vendor: null,
      category: 'Cloud',
      cost: 100,
      billingCycle: 'monthly',
      seats: 1,
      autoRenew: true,
      status: 'active',
      owner: null,
      notes: null,
    });
  });

  it('accepts quoted fields containing commas, quotes and newlines', () => {
    const csv = `${HEADER}\n"Team, ""Ops""","Vendor, Inc",Cloud,100,monthly,2027-01-01,1,true,active,,"First line\nSecond line"`;
    const { validRows, failed } = parseImportCsv(csv);
    expect(failed).toEqual([]);
    expect(validRows[0].name).toBe('Team, "Ops"');
    expect(validRows[0].vendor).toBe('Vendor, Inc');
    expect(validRows[0].notes).toBe('First line\nSecond line');
  });

  it('accepts exactly the maximum number of data rows', () => {
    const rows = Array.from(
      { length: MAX_CSV_ROWS },
      (_, index) => `Tool ${index + 1},,Cloud,100,monthly,2027-01-01,,,,,`,
    );
    const result = parseImportCsv([HEADER, ...rows].join('\n'));
    expect(result.totalRows).toBe(MAX_CSV_ROWS);
    expect(result.validRows).toHaveLength(MAX_CSV_ROWS);
    expect(result.failed).toEqual([]);
  });
});

describe('parseImportCsv – row errors', () => {
  it('reports row numbers relative to the header (header is row 1)', () => {
    const csv = [
      HEADER,
      'Good,,Cloud,100,monthly,2027-01-01,,,,,',
      'Bad,,Travel,100,monthly,2027-01-01,,,,,',
    ].join('\n');
    const result = parseImportCsv(csv);
    expect(result.totalRows).toBe(2);
    expect(result.validRows).toHaveLength(1);
    expect(result.failed).toEqual([
      {
        row: 3,
        errors: [`category: must be one of: ${CATEGORIES.join(', ')}`],
      },
    ]);
  });

  it('reports a wrong column count as a row error instead of failing the file', () => {
    const csv = `${HEADER}\nOnly,three,columns\nGood,,Cloud,100,monthly,2027-01-01,,,,,`;
    const result = parseImportCsv(csv);
    expect(result.failed).toEqual([
      { row: 2, errors: ['expected 11 columns, found 3'] },
    ]);
    expect(result.validRows).toHaveLength(1);
  });

  it('lists every missing required field for an empty row', () => {
    const csv = `${HEADER}\n,,,,,,,,,,`;
    const result = parseImportCsv(csv);
    expect(result.failed).toEqual([
      {
        row: 2,
        errors: [
          'name: is required',
          'category: is required',
          'cost: is required',
          'billingCycle: must be one of monthly, quarterly, yearly',
          'nextRenewalDate: is required',
        ],
      },
    ]);
  });

  it.each([
    ['currency symbol', '$100', 'must be a plain decimal number without currency symbols or thousands separators'],
    ['thousands separator', '"1,000"', 'must be a plain decimal number without currency symbols or thousands separators'],
    ['scientific notation', '1e3', 'must be a plain decimal number without currency symbols or thousands separators'],
    ['letters', 'abc', 'must be a plain decimal number without currency symbols or thousands separators'],
    ['negative', '-1', 'must be a number greater than or equal to 0'],
    ['above maximum', '1000000000.01', 'must be at most 1,000,000,000'],
  ])('rejects cost with %s', (_label, cost, expected) => {
    const result = parseImportCsv(`${HEADER}\nAcme,,Cloud,${cost},monthly,2027-01-01,,,,,`);
    expect(result.failed).toEqual([
      { row: 2, errors: [`cost: ${expected}`] },
    ]);
  });

  it.each([
    ['2027-02-30', 'must be a valid date in YYYY-MM-DD format'],
    ['2027-13-01', 'must be a valid date in YYYY-MM-DD format'],
    ['15/03/2027', 'must be a valid date in YYYY-MM-DD format'],
    ['2027-3-5', 'must be a valid date in YYYY-MM-DD format'],
  ])('rejects date %s', (date, expected) => {
    const result = parseImportCsv(`${HEADER}\nAcme,,Cloud,100,monthly,${date},,,,,`);
    expect(result.failed).toEqual([{ row: 2, errors: [`nextRenewalDate: ${expected}`] }]);
  });

  it.each(['0', '10001', '1.5', 'abc', '-2'])('rejects seats value %s', (seats) => {
    const result = parseImportCsv(`${HEADER}\nAcme,,Cloud,100,monthly,2027-01-01,${seats},,,,`);
    expect(result.failed).toEqual([
      { row: 2, errors: ['seats: must be a whole number from 1 to 10,000'] },
    ]);
  });

  it('rejects invalid autoRenew and status values', () => {
    const result = parseImportCsv(
      `${HEADER}\nAcme,,Cloud,100,monthly,2027-01-01,1,maybe,deleted,,`,
    );
    expect(result.failed).toEqual([
      {
        row: 2,
        errors: [
          'autoRenew: must be true or false',
          'status: must be one of active, paused, cancelled',
        ],
      },
    ]);
  });

  it('rejects over-long text fields', () => {
    const longName = 'n'.repeat(81);
    const longVendor = 'v'.repeat(81);
    const longOwner = 'o'.repeat(81);
    const longNotes = 'x'.repeat(501);
    const result = parseImportCsv(
      `${HEADER}\n${longName},${longVendor},Cloud,100,monthly,2027-01-01,1,,,${longOwner},${longNotes}`,
    );
    expect(result.failed).toEqual([
      {
        row: 2,
        errors: [
          'name: must be at most 80 characters',
          'vendor: must be at most 80 characters',
          'owner: must be at most 80 characters',
          'notes: must be at most 500 characters',
        ],
      },
    ]);
  });

  it('collects multiple errors on the same row in field order', () => {
    const result = parseImportCsv(
      `${HEADER}\n,${'v'.repeat(81)},Unknown,\$5,weekly,2027-02-30,0,maybe,bogus,${'o'.repeat(81)},`,
    );
    expect(result.failed).toEqual([
      {
        row: 2,
        errors: [
          'name: is required',
          'vendor: must be at most 80 characters',
          `category: must be one of: ${CATEGORIES.join(', ')}`,
          'cost: must be a plain decimal number without currency symbols or thousands separators',
          'billingCycle: must be one of monthly, quarterly, yearly',
          'nextRenewalDate: must be a valid date in YYYY-MM-DD format',
          'seats: must be a whole number from 1 to 10,000',
          'autoRenew: must be true or false',
          'status: must be one of active, paused, cancelled',
          'owner: must be at most 80 characters',
        ],
      },
    ]);
  });
});

describe('parseImportCsv – whole-file errors', () => {
  it.each([
    ['empty buffer', ''],
    ['whitespace and BOM only', '\uFEFF  \r\n  \n'],
  ])('rejects an empty file (%s)', (_label, content) => {
    expectBadRequest(() => parseImportCsv(content), 'CSV file is empty');
  });

  it('rejects a file with a header but no data rows', () => {
    expectBadRequest(() => parseImportCsv(HEADER), 'no data rows');
  });

  it('rejects missing required headers and names them', () => {
    expectBadRequest(
      () => parseImportCsv('name,category,vendor\nAcme,Cloud,Acme Inc'),
      'CSV is missing required columns: cost, billingcycle, nextrenewaldate',
    );
  });

  it('rejects duplicate headers case-insensitively', () => {
    expectBadRequest(
      () => parseImportCsv(`${HEADER},NAME\nAcme,,Cloud,1,monthly,2027-01-01,,,,,x`),
      'Duplicate CSV header: name',
    );
  });

  it('rejects malformed CSV (unterminated quote)', () => {
    expectBadRequest(() => parseImportCsv(`${HEADER}\n"Acme,,Cloud,1,monthly,2027-01-01,,,,,`));
  });

  it('rejects more than 500 data rows before validating or inserting', () => {
    const rows = Array.from(
      { length: MAX_CSV_ROWS + 1 },
      (_, index) => `Tool ${index + 1},,Cloud,100,monthly,2027-01-01,,,,,`,
    );
    expectBadRequest(() => parseImportCsv([HEADER, ...rows].join('\n')), 'at most 500');
  });
});

describe('buildExportCsv', () => {
  it('exports BOM, canonical header and nothing else for an empty account', () => {
    const csv = buildExportCsv([]);
    expect(csv).toBe(`\uFEFF${CSV_COLUMNS.join(',')}\n`);
  });

  it('exports canonical column order, formatted dates/booleans and empty null cells', () => {
    const csv = buildExportCsv([
      {
        name: 'Figma Org',
        vendor: null,
        category: 'Design',
        cost: 1200.5,
        billingCycle: 'yearly',
        nextRenewalDate: parseDateOnly('2027-03-05'),
        seats: 5,
        autoRenew: true,
        status: 'active',
        owner: null,
        notes: undefined,
      },
      {
        name: 'GitHub',
        vendor: 'GitHub Inc',
        category: 'Dev Tools',
        cost: 0,
        billingCycle: 'monthly',
        nextRenewalDate: parseDateOnly('2027-01-31'),
        seats: 1,
        autoRenew: false,
        status: 'cancelled',
        owner: 'Priya',
        notes: 'Ended',
      },
    ]);

    expect(csv.startsWith(`\uFEFF${HEADER}\n`)).toBe(true);
    const rows = parse(csv, { bom: true, columns: true, skip_empty_lines: true });
    expect(rows).toEqual([
      {
        name: 'Figma Org',
        vendor: '',
        category: 'Design',
        cost: '1200.5',
        billingCycle: 'yearly',
        nextRenewalDate: '2027-03-05',
        seats: '5',
        autoRenew: 'true',
        status: 'active',
        owner: '',
        notes: '',
      },
      {
        name: 'GitHub',
        vendor: 'GitHub Inc',
        category: 'Dev Tools',
        cost: '0',
        billingCycle: 'monthly',
        nextRenewalDate: '2027-01-31',
        seats: '1',
        autoRenew: 'false',
        status: 'cancelled',
        owner: 'Priya',
        notes: 'Ended',
      },
    ]);
  });

  it('quotes commas, quotes and newlines per RFC 4180', () => {
    const csv = buildExportCsv([
      {
        name: 'Team, "Ops"',
        vendor: null,
        category: 'Other',
        cost: 100,
        billingCycle: 'monthly',
        nextRenewalDate: parseDateOnly('2027-01-01'),
        seats: 1,
        autoRenew: true,
        status: 'active',
        owner: null,
        notes: 'Line 1\nLine 2',
      },
    ]);
    expect(csv).toContain('"Team, ""Ops"""');
    expect(csv).toContain('"Line 1\nLine 2"');
    const rows = parse(csv, { bom: true, columns: true, skip_empty_lines: true });
    expect(rows[0].name).toBe('Team, "Ops"');
    expect(rows[0].notes).toBe('Line 1\nLine 2');
  });

  it('escapes cells that start with spreadsheet formula characters', () => {
    const base = {
      category: 'Cloud',
      cost: 100,
      billingCycle: 'monthly',
      nextRenewalDate: parseDateOnly('2027-01-01'),
      seats: 1,
      autoRenew: true,
      status: 'active',
    };
    const csv = buildExportCsv([
      {
        ...base,
        name: '=SUM(A1:A2)',
        vendor: '+cmd|calc',
        owner: '@evil',
        notes: '-1+1',
      },
      {
        ...base,
        name: '\tTabbed',
        vendor: 'safe = inside',
        owner: '\rCR',
        notes: 'Safe',
      },
    ]);
    const rows = parse(csv, { bom: true, columns: true, skip_empty_lines: true });
    expect(rows[0]).toMatchObject({
      name: "'=SUM(A1:A2)",
      vendor: "'+cmd|calc",
      owner: "'@evil",
      notes: "'-1+1",
    });
    expect(rows[1]).toMatchObject({
      name: "'\tTabbed",
      vendor: 'safe = inside',
      owner: "'\rCR",
      notes: 'Safe',
    });
  });

  it('sanitizes only string cells that begin with a formula character', () => {
    expect(sanitizeTextCell(null)).toBe('');
    expect(sanitizeTextCell(undefined)).toBe('');
    expect(sanitizeTextCell('Normal')).toBe('Normal');
    expect(sanitizeTextCell('=1')).toBe("'=1");
    expect(sanitizeTextCell('x=1')).toBe('x=1');
  });

  it('formats dates from Date objects using UTC calendar parts', () => {
    const csv = buildExportCsv([
      {
        name: 'Cloud',
        category: 'Cloud',
        cost: 1,
        billingCycle: 'monthly',
        nextRenewalDate: new Date('2027-08-09T00:00:00.000Z'),
        seats: 1,
        autoRenew: true,
        status: 'active',
      },
    ]);
    expect(csv).toContain('2027-08-09');
    expect(formatDateOnly(parseDateOnly('2027-08-09'))).toBe('2027-08-09');
  });

  it('writes very small costs without scientific notation so they re-import cleanly', () => {
    const base = {
      name: 'Tiny Meter',
      category: 'Analytics',
      billingCycle: 'monthly',
      nextRenewalDate: parseDateOnly('2027-01-01'),
      seats: 1,
      autoRenew: true,
      status: 'active',
    };
    const csv = buildExportCsv([
      { ...base, cost: 0.0000001 },
      { ...base, name: 'Small Meter', cost: 0.00001234 },
    ]);
    const rows = parse(csv, { bom: true, columns: true, skip_empty_lines: true });
    expect(rows.map((row) => row.cost)).toEqual(['0.0000001', '0.00001234']);

    const reimported = parseImportCsv(csv);
    expect(reimported.failed).toEqual([]);
    expect(reimported.validRows.map((row) => row.cost)).toEqual([0.0000001, 0.00001234]);
  });
});
