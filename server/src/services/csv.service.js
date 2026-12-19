const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');
const AppError = require('../utils/AppError');
const Subscription = require('../models/Subscription');
const renewalService = require('./renewal.service');
const { parseDateOnly, formatDateOnly, todayStringUTC } = require('../utils/dates');
const {
  CATEGORIES,
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
  MAX_COST,
  MAX_CSV_ROWS,
  CSV_COLUMNS,
} = require('../utils/constants');

const HEADER_TO_FIELD = Object.freeze({
  name: 'name',
  vendor: 'vendor',
  category: 'category',
  cost: 'cost',
  billingcycle: 'billingCycle',
  nextrenewaldate: 'nextRenewalDate',
  seats: 'seats',
  autorenew: 'autoRenew',
  status: 'status',
  owner: 'owner',
  notes: 'notes',
});

const REQUIRED_HEADERS = Object.freeze([
  'name',
  'category',
  'cost',
  'billingcycle',
  'nextrenewaldate',
]);

const CATEGORY_BY_LOWER = new Map(CATEGORIES.map((value) => [value.toLowerCase(), value]));
const CYCLE_BY_LOWER = new Map(BILLING_CYCLES.map((value) => [value.toLowerCase(), value]));
const STATUS_BY_LOWER = new Map(
  SUBSCRIPTION_STATUSES.map((value) => [value.toLowerCase(), value]),
);
const AUTO_RENEW_VALUES = new Map([
  ['true', true],
  ['yes', true],
  ['1', true],
  ['false', false],
  ['no', false],
  ['0', false],
]);
const FORMULA_PREFIXES = new Set(['=', '+', '-', '@', '\t', '\r']);

function wholeFileError(message) {
  return new AppError(400, 'VALIDATION_ERROR', message);
}

function normalizeHeaders(headerRow) {
  const seen = new Set();
  const columnIndex = {};

  headerRow.forEach((cell, index) => {
    const normalized = String(cell ?? '').trim().toLowerCase();
    if (!normalized) return;
    if (seen.has(normalized)) {
      throw wholeFileError(`Duplicate CSV header: ${normalized}`);
    }
    seen.add(normalized);
    const field = HEADER_TO_FIELD[normalized];
    if (field) columnIndex[field] = index;
  });

  const missing = REQUIRED_HEADERS.filter((name) => !seen.has(name));
  if (missing.length > 0) {
    throw wholeFileError(`CSV is missing required columns: ${missing.join(', ')}`);
  }

  return columnIndex;
}

function validateRow(cells) {
  const errors = [];
  const fail = (field, message) => errors.push(`${field}: ${message}`);
  const text = (field) => String(cells[field] ?? '').trim();

  const name = text('name');
  if (!name) fail('name', 'is required');
  else if (name.length > 80) fail('name', 'must be at most 80 characters');

  const vendor = text('vendor');
  if (vendor.length > 80) fail('vendor', 'must be at most 80 characters');

  const categoryRaw = text('category');
  const category = CATEGORY_BY_LOWER.get(categoryRaw.toLowerCase());
  if (!categoryRaw) fail('category', 'is required');
  else if (!category) {
    fail('category', `must be one of: ${CATEGORIES.join(', ')}`);
  }

  const costRaw = text('cost');
  let cost;
  if (!costRaw) {
    fail('cost', 'is required');
  } else if (!/^-?\d+(?:\.\d+)?$/.test(costRaw)) {
    fail('cost', 'must be a plain decimal number without currency symbols or thousands separators');
  } else {
    const parsed = Number(costRaw);
    if (!Number.isFinite(parsed) || parsed > MAX_COST) {
      fail('cost', 'must be at most 1,000,000,000');
    } else if (parsed < 0 || costRaw.startsWith('-')) {
      fail('cost', 'must be a number greater than or equal to 0');
    } else {
      cost = parsed;
    }
  }

  const cycleRaw = text('billingCycle');
  const billingCycle = CYCLE_BY_LOWER.get(cycleRaw.toLowerCase());
  if (!billingCycle) {
    fail('billingCycle', `must be one of ${BILLING_CYCLES.join(', ')}`);
  }

  const renewalRaw = text('nextRenewalDate');
  const nextRenewalDate = renewalRaw ? parseDateOnly(renewalRaw) : null;
  if (!renewalRaw) fail('nextRenewalDate', 'is required');
  else if (!nextRenewalDate) {
    fail('nextRenewalDate', 'must be a valid date in YYYY-MM-DD format');
  }

  const seatsRaw = text('seats');
  let seats = 1;
  if (seatsRaw !== '') {
    const parsedSeats = /^\d+$/.test(seatsRaw) ? Number(seatsRaw) : NaN;
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1 || parsedSeats > 10000) {
      fail('seats', 'must be a whole number from 1 to 10,000');
    } else {
      seats = parsedSeats;
    }
  }

  const autoRenewRaw = text('autoRenew').toLowerCase();
  let autoRenew = true;
  if (autoRenewRaw !== '') {
    if (!AUTO_RENEW_VALUES.has(autoRenewRaw)) {
      fail('autoRenew', 'must be true or false');
    } else {
      autoRenew = AUTO_RENEW_VALUES.get(autoRenewRaw);
    }
  }

  const statusRaw = text('status').toLowerCase();
  let status = 'active';
  if (statusRaw !== '') {
    const canonical = STATUS_BY_LOWER.get(statusRaw);
    if (!canonical) fail('status', `must be one of ${SUBSCRIPTION_STATUSES.join(', ')}`);
    else status = canonical;
  }

  const owner = text('owner');
  if (owner.length > 80) fail('owner', 'must be at most 80 characters');

  const notes = text('notes');
  if (notes.length > 500) fail('notes', 'must be at most 500 characters');

  if (errors.length > 0) return { errors };

  return {
    errors: [],
    doc: {
      name,
      vendor: vendor || null,
      category,
      cost,
      billingCycle,
      nextRenewalDate,
      seats,
      autoRenew,
      status,
      owner: owner || null,
      notes: notes || null,
    },
  };
}

/**
 * Parses an uploaded CSV file into validated subscription documents.
 * Whole-file problems (empty file, malformed CSV, missing/duplicate headers,
 * row limit) throw AppError(400). Row-level problems are collected in `failed`
 * with the 1-based record number (header is row 1).
 */
function parseImportCsv(fileBuffer) {
  const text = Buffer.isBuffer(fileBuffer) ? fileBuffer.toString('utf8') : String(fileBuffer ?? '');
  if (text.replace(/^\uFEFF/, '').trim() === '') {
    throw wholeFileError('CSV file is empty');
  }

  let records;
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      relax_quotes: false,
      trim: false,
    });
  } catch {
    throw wholeFileError('Malformed CSV file');
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw wholeFileError('CSV file is empty');
  }

  const headerRow = records[0];
  const columnIndex = normalizeHeaders(headerRow);
  const rows = records.slice(1);

  if (rows.length === 0) throw wholeFileError('CSV file has no data rows');
  if (rows.length > MAX_CSV_ROWS) {
    throw wholeFileError(`CSV file must contain at most ${MAX_CSV_ROWS} data rows`);
  }

  const validRows = [];
  const failed = [];

  rows.forEach((cells, index) => {
    const rowNumber = index + 2;
    if (cells.length !== headerRow.length) {
      failed.push({
        row: rowNumber,
        errors: [`expected ${headerRow.length} columns, found ${cells.length}`],
      });
      return;
    }

    const mapped = {};
    for (const [field, column] of Object.entries(columnIndex)) {
      mapped[field] = cells[column];
    }

    const result = validateRow(mapped);
    if (result.errors.length > 0) {
      failed.push({ row: rowNumber, errors: result.errors });
    } else {
      validRows.push(result.doc);
    }
  });

  return { totalRows: rows.length, validRows, failed };
}

function sanitizeTextCell(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (text.length > 0 && FORMULA_PREFIXES.has(text[0])) return `'${text}`;
  return text;
}

/**
 * Formats a non-negative number without scientific notation so small costs
 * (for example 0.0000001, which String() renders as "1e-7") stay importable.
 */
function formatPlainDecimal(value) {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '';
  const raw = String(number);
  if (!/e/i.test(raw)) return raw;

  const [mantissa, exponentText] = raw.toLowerCase().split('e');
  const exponent = Number(exponentText);
  const negative = mantissa.startsWith('-');
  const [integerPart, fractionPart = ''] = mantissa.replace('-', '').split('.');
  const digits = `${integerPart}${fractionPart}`;
  const decimalPosition = integerPart.length + exponent;

  let expanded;
  if (decimalPosition <= 0) {
    expanded = `0.${'0'.repeat(-decimalPosition)}${digits}`;
  } else if (decimalPosition >= digits.length) {
    expanded = `${digits}${'0'.repeat(decimalPosition - digits.length)}`;
  } else {
    expanded = `${digits.slice(0, decimalPosition)}.${digits.slice(decimalPosition)}`;
  }
  return `${negative ? '-' : ''}${expanded}`;
}

function toExportRecord(doc) {
  return {
    name: sanitizeTextCell(doc.name),
    vendor: sanitizeTextCell(doc.vendor),
    category: doc.category,
    cost: formatPlainDecimal(doc.cost),
    billingCycle: doc.billingCycle,
    nextRenewalDate: formatDateOnly(doc.nextRenewalDate) ?? '',
    seats: doc.seats,
    autoRenew: doc.autoRenew ? 'true' : 'false',
    status: doc.status,
    owner: sanitizeTextCell(doc.owner),
    notes: sanitizeTextCell(doc.notes),
  };
}

/** Builds the downloadable CSV (UTF-8 BOM + canonical header + rows). */
function buildExportCsv(docs) {
  const body = stringify(docs.map(toExportRecord), {
    header: true,
    columns: CSV_COLUMNS,
    record_delimiter: '\n',
  });
  return `\uFEFF${body}`;
}

/**
 * Validates the whole file, inserts valid rows, and refreshes renewal dates
 * and alerts for the user. Invalid rows are skipped and reported.
 */
async function importSubscriptions(userId, fileBuffer) {
  const { totalRows, validRows, failed } = parseImportCsv(fileBuffer);
  if (validRows.length > 0) {
    await Subscription.insertMany(
      validRows.map((row) => ({ ...row, userId })),
      { ordered: false },
    );
    await renewalService.ensureFreshForUser(userId, { force: true });
  }
  return { totalRows, imported: validRows.length, failed };
}

/** Returns all of a user's subscriptions as a re-importable CSV attachment. */
async function exportSubscriptions(userId) {
  const docs = await Subscription.find({ userId }).sort({ createdAt: 1, _id: 1 }).lean();
  return {
    filename: `duely-subscriptions-${todayStringUTC()}.csv`,
    csv: buildExportCsv(docs),
  };
}

module.exports = {
  parseImportCsv,
  buildExportCsv,
  sanitizeTextCell,
  importSubscriptions,
  exportSubscriptions,
};
