const { parse } = require('csv-parse/sync');
const AppError = require('../utils/AppError');
const { startOfUTCDay, formatDateOnly, addMonthsUTC } = require('../utils/dates');
const { round2 } = require('../utils/money');
const { MAX_COST } = require('../utils/constants');
const { matchServiceFromDescription } = require('./serviceCatalog');
const { parseFlexibleDate, slugify, inferCategory, toPublicCandidate } = require('./receipt.service');

const MAX_TRANSACTIONS = 5000;
const MAX_STATEMENT_BYTES = 1024 * 1024;

const HEADER_ALIASES = Object.freeze({
  date: [
    'date',
    'transaction date',
    'txn date',
    'value date',
    'posting date',
    'booking date',
    'trans date',
    'tran date',
    'date of transaction',
    'transaction dt',
  ],
  description: [
    'description',
    'narration',
    'particulars',
    'details',
    'transaction details',
    'transaction remarks',
    'remarks',
    'merchant',
    'merchant name',
    'payee',
    'transaction description',
    'transaction narration',
    'narrative',
    'transaction',
    'name',
  ],
  amount: ['amount', 'transaction amount', 'amt', 'value', 'amount inr', 'amount usd'],
  debit: [
    'debit',
    'withdrawal',
    'withdrawal amt',
    'withdrawal amount',
    'debit amount',
    'debit inr',
    'dr',
    'paid out',
    'money out',
    'withdrawals',
  ],
  credit: [
    'credit',
    'deposit',
    'deposit amt',
    'deposit amount',
    'credit amount',
    'credit inr',
    'cr',
    'paid in',
    'money in',
    'deposits',
  ],
  type: ['type', 'dr cr', 'dr/cr', 'transaction type', 'cr/dr'],
});

const HEADER_LOOKUP = new Map();
for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
  for (const alias of aliases) HEADER_LOOKUP.set(alias, field);
}

function normalizeHeaderCell(cell) {
  return String(cell ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\((?:inr|usd|eur|gbp|rs\.?|₹|\$)\)/gi, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, ' ')
    .trim();
}

function detectDelimiter(text) {
  const lines = String(text || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .slice(0, 8);
  const candidates = [',', ';', '\t'];
  let best = ',';
  let bestCount = 0;
  for (const delimiter of candidates) {
    let count = 0;
    for (const line of lines) {
      let inQuotes = false;
      for (const char of line) {
        if (char === '"') inQuotes = !inQuotes;
        else if (!inQuotes && char === delimiter) count += 1;
      }
    }
    if (count > bestCount) {
      best = delimiter;
      bestCount = count;
    }
  }
  return best;
}

function findHeaderRow(rows) {
  const limit = Math.min(rows.length, 40);
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    const row = rows[rowIndex];
    if (!Array.isArray(row) || row.length < 3) continue;
    const columns = {};
    row.forEach((cell, columnIndex) => {
      const field = HEADER_LOOKUP.get(normalizeHeaderCell(cell));
      if (field && columns[field] === undefined) columns[field] = columnIndex;
    });
    if (
      columns.date !== undefined &&
      columns.description !== undefined &&
      (columns.amount !== undefined || columns.debit !== undefined)
    ) {
      return { headerIndex: rowIndex, columns };
    }
  }
  return null;
}

function parseDateCell(raw, dateFormat) {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  const numericOrder = dateFormat === 'mdy' ? 'mdy' : dateFormat === 'dmy' ? 'dmy' : 'auto';
  const ambiguityFallback = dateFormat === 'mdy' ? 'mdy' : 'dmy';
  return parseFlexibleDate(value, { numericOrder, ambiguityFallback });
}

function parseAmountCell(raw) {
  let text = String(raw ?? '')
    .replace(/\u00a0/g, ' ')
    .trim();
  if (!text) return { empty: true, amount: null, currency: null };

  const currencyMatch = /(₹|US\$|Rs\.?|INR|USD|EUR|€|£|GBP|\$)/i.exec(text);
  let currency = null;
  if (currencyMatch) {
    const marker = currencyMatch[1].toLowerCase();
    if (marker === '₹' || marker === 'rs' || marker === 'rs.' || marker === 'inr') currency = 'INR';
    else if (marker === '$' || marker === 'us$' || marker === 'usd') currency = 'USD';
    else if (marker === '€' || marker === 'eur') currency = 'EUR';
    else if (marker === '£' || marker === 'gbp') currency = 'GBP';
  }

  let creditMarker = false;
  if (/\bcr\.?\s*$/i.test(text)) {
    creditMarker = true;
    text = text.replace(/\bcr\.?\s*$/i, '').trim();
  }
  text = text.replace(/\bdr\.?\s*$/i, '').trim();

  const negative = /^\(.*\)$/.test(text) || /^-/.test(text) || /-\s*$/.test(text);
  const cleaned = text.replace(/[₹$€£,()\s]/g, '').replace(/(usd|inr|eur|gbp|rs\.?)/gi, '');
  if (!/^[-+]?\d+(?:\.\d+)?$/.test(cleaned)) {
    return { empty: false, amount: null, currency, invalid: true };
  }
  const numeric = Number(cleaned);
  if (!Number.isFinite(numeric)) return { empty: false, amount: null, currency, invalid: true };
  return {
    empty: false,
    amount: numeric,
    currency,
    negative: negative || numeric < 0,
    creditMarker,
  };
}

const NOISE_TOKENS = new Set([
  'upi',
  'neft',
  'imps',
  'rtgs',
  'pos',
  'ach',
  'nach',
  'ecs',
  'mmt',
  'payu',
  'razorpay',
  'billdesk',
  'cc',
  'avenue',
  'payment',
  'payments',
  'txn',
  'transaction',
  'transfer',
  'debit',
  'card',
  'purchase',
  'autopay',
  'mandate',
  'collect',
  'request',
  'ref',
  'refno',
  'via',
  'to',
  'from',
  'by',
  'online',
  'mobile',
  'netbanking',
  'inb',
  'atm',
  'wdl',
  'dep',
  'dr',
  'cr',
  'subscription',
  'subscriptions',
  'recurring',
  'inv',
  'invoice',
  'invno',
  'bill',
  'order',
  'pvt',
  'ltd',
  'limited',
  'llp',
  'inc',
  'llc',
  'india',
  'ind',
  'usa',
  'uk',
  'sg',
  'in',
  'com',
  'www',
  'net',
]);

const TITLE_CASE_SMALL = new Set(['of', 'and', 'for', 'the', 'to', 'in', 'on']);

function titleCase(value) {
  return value
    .split(' ')
    .filter(Boolean)
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (index > 0 && TITLE_CASE_SMALL.has(lower)) return lower;
      if (lower === 'aws') return 'AWS';
      if (lower === 'gcp') return 'GCP';
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Cleans a raw bank narration into a readable merchant name and grouping key.
 */
function normalizeMerchant(description) {
  const raw = String(description ?? '').replace(/\u00a0/g, ' ').trim();
  const catalogMatch = matchServiceFromDescription(raw);
  if (catalogMatch) {
    return {
      key: catalogMatch.key,
      name: catalogMatch.name,
      vendor: catalogMatch.vendor,
      category: catalogMatch.category,
      catalogMatch: true,
    };
  }

  const tokens = raw
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => {
      if (!token) return false;
      if (!/[a-zA-Z]{2,}/.test(token)) return false;
      if (/\d{3,}/.test(token)) return false;
      const lower = token.toLowerCase();
      if (NOISE_TOKENS.has(lower)) return false;
      return lower.length >= 2;
    });

  // Prefer tokens that start with a letter and are not just card network or
  // bank noise; keep up to three tokens in their original order.
  const significant = tokens.filter((token) => /^[a-zA-Z][a-zA-Z.&'-]*$/.test(token)).slice(0, 3);
  let name = titleCase(significant.join(' '));
  if (name.length > 60) name = name.slice(0, 60).trim();
  if (name.length < 2) {
    name = titleCase(
      raw
        .replace(/[^a-zA-Z ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .split(' ')
        .filter((word) => word.length >= 2)
        .slice(0, 2)
        .join(' '),
    );
  }
  if (name.length < 2) name = 'Unknown merchant';

  return {
    key: `custom:${slugify(name)}`,
    name,
    vendor: name,
    category: inferCategory(raw),
    catalogMatch: false,
  };
}

const CYCLE_RULES = [
  { billingCycle: 'monthly', months: 1, minDays: 26, maxDays: 36, idealDays: 30.4, maxDeviation: 8 },
  { billingCycle: 'quarterly', months: 3, minDays: 80, maxDays: 100, idealDays: 91.3, maxDeviation: 20 },
  { billingCycle: 'yearly', months: 12, minDays: 330, maxDays: 400, idealDays: 365.25, maxDeviation: 55 },
];

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** Detects a supported billing cycle from transaction dates sorted ascending. */
function detectCycle(dates) {
  if (dates.length < 2) return null;
  const gaps = [];
  for (let i = 1; i < dates.length; i += 1) {
    gaps.push(Math.round((dates[i].getTime() - dates[i - 1].getTime()) / 86_400_000));
  }
  for (const rule of CYCLE_RULES) {
    const medianGap = median(gaps);
    if (medianGap < rule.minDays || medianGap > rule.maxDays) continue;
    const inRange = gaps.filter(
      (gap) => gap >= rule.minDays - rule.maxDeviation && gap <= rule.maxDays + rule.maxDeviation,
    ).length;
    if (dates.length === 2) {
      if (gaps[0] >= rule.minDays && gaps[0] <= rule.maxDays) return rule;
      continue;
    }
    if (inRange / gaps.length >= 0.6) return rule;
  }
  return null;
}

function distinctByDay(transactions) {
  const byDay = new Map();
  for (const tx of transactions) {
    const day = formatDateOnly(tx.date);
    if (!byDay.has(day)) byDay.set(day, tx);
  }
  return [...byDay.values()].sort((a, b) => a.date - b.date);
}

function rollForward(date, months, today) {
  let next = addMonthsUTC(date, months);
  let guard = 0;
  while (next.getTime() < today.getTime() && guard < 240) {
    next = addMonthsUTC(next, months);
    guard += 1;
  }
  return next;
}

/**
 * Finds the best recurring cluster for one merchant. Tries a tight amount
 * cluster (5%, two charges) first, then a wider cluster (15%, three charges)
 * to allow small tax changes while rejecting irregular bills.
 */
function findRecurringCluster(transactions, today) {
  const asc = distinctByDay(transactions);
  if (asc.length < 2) return null;

  const attempts = [
    { tolerance: 0.05, minCount: 2 },
    { tolerance: 0.08, minCount: 3 },
  ];

  for (const attempt of attempts) {
    for (let anchorIndex = asc.length - 1; anchorIndex >= 0; anchorIndex -= 1) {
      const anchor = asc[anchorIndex];
      const cluster = asc.filter((tx) => {
        const diff = Math.abs(tx.amount - anchor.amount);
        return diff <= anchor.amount * attempt.tolerance + 0.005;
      });
      if (cluster.length < attempt.minCount) continue;
      const cycle = detectCycle(cluster.map((tx) => tx.date));
      if (!cycle) continue;
      const latest = cluster[cluster.length - 1];
      return {
        cycle,
        cluster,
        latest,
        nextDate: rollForward(latest.date, cycle.months, today),
      };
    }
  }
  return null;
}

function statementError(message) {
  return new AppError(400, 'VALIDATION_ERROR', message);
}

/**
 * Analyzes a bank or card statement CSV and returns recurring-charge
 * candidates. The file is parsed in memory and never persisted.
 */
function analyzeStatement(buffer, { now = new Date(), dateFormat = 'auto' } = {}) {
  if (!buffer || buffer.length === 0) throw statementError('The CSV file is empty');
  if (buffer.length > MAX_STATEMENT_BYTES) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'Statement file must be 1 MB or smaller');
  }
  const text = buffer.toString('utf8');
  if (!text.trim()) throw statementError('The CSV file is empty');

  let rows;
  try {
    rows = parse(text, {
      bom: true,
      delimiter: detectDelimiter(text),
      relax_column_count: true,
      relax_quotes: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch {
    throw statementError('Could not parse the CSV file');
  }

  const header = findHeaderRow(rows);
  if (!header) {
    throw statementError(
      'Could not find date, description and amount columns. Use a CSV with a header row and one transaction per row.',
    );
  }
  if (rows.length - header.headerIndex - 1 > MAX_TRANSACTIONS) {
    throw statementError(`Statement has too many rows (maximum ${MAX_TRANSACTIONS.toLocaleString('en-US')})`);
  }

  const today = startOfUTCDay(now);
  const groups = new Map();
  let transactionsScanned = 0;

  for (let i = header.headerIndex + 1; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row)) continue;
    const get = (field) => {
      const index = header.columns[field];
      return index === undefined ? '' : String(row[index] ?? '').trim();
    };
    const rawDate = get('date');
    const rawDescription = get('description');
    if (!rawDate || !rawDescription) continue;

    const typeValue = get('type').toLowerCase();
    if (/\b(cr|credit|deposit)\b/.test(typeValue) && !/\bdr\b/.test(typeValue)) continue;

    const date = parseDateCell(rawDate, dateFormat);
    if (!date) continue;

    let amount = null;
    let currency = null;
    if (header.columns.debit !== undefined) {
      const debit = parseAmountCell(get('debit'));
      if (!debit.empty) {
        if (debit.amount === null || debit.creditMarker) continue;
        amount = Math.abs(debit.amount);
        currency = debit.currency;
      } else if (header.columns.amount !== undefined) {
        const parsed = parseAmountCell(get('amount'));
        if (parsed.empty || parsed.amount === null || parsed.creditMarker || parsed.negative) continue;
        amount = Math.abs(parsed.amount);
        currency = parsed.currency;
      } else {
        continue;
      }
    } else {
      const parsed = parseAmountCell(get('amount'));
      if (parsed.empty || parsed.amount === null || parsed.creditMarker || parsed.negative) continue;
      amount = Math.abs(parsed.amount);
      currency = parsed.currency;
    }

    const rounded = round2(amount);
    if (!Number.isFinite(rounded) || rounded <= 0 || rounded > MAX_COST) continue;

    const merchant = normalizeMerchant(rawDescription);
    if (!groups.has(merchant.key)) {
      groups.set(merchant.key, { merchant, transactions: [], currency: null });
    }
    const group = groups.get(merchant.key);
    group.transactions.push({ date, amount: rounded, description: rawDescription });
    if (!group.currency && currency) group.currency = currency;
    transactionsScanned += 1;
  }

  if (transactionsScanned === 0) {
    throw statementError('No transactions with a valid date and amount were found in the statement');
  }

  const candidates = [];
  for (const group of groups.values()) {
    if (group.transactions.length < 2) continue;
    const found = findRecurringCluster(group.transactions, today);
    if (!found) continue;

    const { merchant, currency } = group;
    const count = found.cluster.length;
    const lastDay = formatDateOnly(found.latest.date);

    candidates.push({
      name: merchant.name.slice(0, 80),
      vendor: merchant.vendor.slice(0, 80),
      category: merchant.category,
      cost: found.latest.amount,
      billingCycle: found.cycle.billingCycle,
      nextRenewalDate: formatDateOnly(found.nextDate),
      seats: 1,
      autoRenew: true,
      status: 'active',
      owner: null,
      notes: '',
      source: 'statement',
      confidence: merchant.catalogMatch
        ? count >= 3
          ? 'high'
          : 'medium'
        : count >= 3
          ? 'medium'
          : 'low',
      detectedCurrency: currency,
      evidence: `${count} payments found, last on ${lastDay}`,
      _matchKey: merchant.key,
      _explicitDate: false,
      _reference: found.latest.date.getTime(),
    });
  }

  candidates.sort((a, b) => {
    const rank = { high: 3, medium: 2, low: 1 };
    return rank[b.confidence] - rank[a.confidence] || b.cost - a.cost || a.name.localeCompare(b.name);
  });

  return {
    candidates: candidates.map(toPublicCandidate),
    transactionsScanned,
  };
}

module.exports = {
  analyzeStatement,
  normalizeMerchant,
  detectCycle,
  findHeaderRow,
  detectDelimiter,
  parseAmountCell,
  parseDateCell,
  findRecurringCluster,
};
