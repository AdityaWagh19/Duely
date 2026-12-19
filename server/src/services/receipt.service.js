const { simpleParser } = require('mailparser');
const { startOfUTCDay, formatDateOnly, addMonthsUTC } = require('../utils/dates');
const { CYCLE_MONTHS, round2 } = require('../utils/money');
const { MAX_COST } = require('../utils/constants');
const { matchService, detectPlan } = require('./serviceCatalog');

const MONTHS = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
const MONTH_ALTERNATION = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const MONTH_PATTERN = `(${MONTH_ALTERNATION})[a-z]*`;
const NON_CAPTURING_MONTH = `(?:${MONTH_ALTERNATION})[a-z]*`;
const MAX_TEXT_LENGTH = 40000;
const MAX_SCAN_MESSAGES = 300;

function normalizeWhitespace(value) {
  return String(value || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeEntities(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)));
}

/** Converts basic HTML email bodies into readable plain text. */
function htmlToText(html) {
  if (!html) return '';
  return decodeEntities(
    String(html)
      .replace(/<(script|style|head)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

function makeUtcDate(year, month, day, minYear = 2000, maxYear = 2100) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < minYear || year > maxYear || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function expandYear(value) {
  const year = Number(value);
  if (!Number.isFinite(year)) return null;
  if (year >= 100) return year;
  return year >= 70 ? 1900 + year : 2000 + year;
}

/**
 * Parses date strings found in receipts and statements without using
 * `new Date(string)` for date-only values. Numeric slash/dash dates follow
 * `numericOrder` (dmy, mdy, auto) and fall back to `ambiguityFallback` when
 * ambiguous. Returns a Date at UTC midnight or null.
 */
function parseFlexibleDate(raw, { numericOrder = 'auto', ambiguityFallback = 'dmy' } = {}) {
  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) return null;
    const day = startOfUTCDay(raw);
    const year = day.getUTCFullYear();
    return year >= 2000 && year <= 2100 ? day : null;
  }
  if (typeof raw !== 'string') return null;

  let text = raw
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/, '')
    .replace(/\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?$/i, '')
    .replace(/(\d)(st|nd|rd|th)\b/gi, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;

  let match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (match) return makeUtcDate(Number(match[1]), Number(match[2]), Number(match[3]));

  const monthFirst = new RegExp(`^${MONTH_PATTERN}\\.?[\\s-]+(\\d{1,2})[\\s-]+(\\d{2,4})$`, 'i').exec(text);
  if (monthFirst) {
    const month = MONTHS[monthFirst[1].toLowerCase().slice(0, 3)];
    const day = Number(monthFirst[2]);
    const year = expandYear(monthFirst[3]);
    return year ? makeUtcDate(year, month, day) : null;
  }

  const dayFirst = new RegExp(`^(\\d{1,2})[\\s-]+${MONTH_PATTERN}\\.?[\\s-]+(\\d{2,4})$`, 'i').exec(text);
  if (dayFirst) {
    const day = Number(dayFirst[1]);
    const month = MONTHS[dayFirst[2].toLowerCase().slice(0, 3)];
    const year = expandYear(dayFirst[3]);
    return year ? makeUtcDate(year, month, day) : null;
  }

  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(text);
  if (match) {
    const a = Number(match[1]);
    const b = Number(match[2]);
    const year = expandYear(match[3]);
    if (!year) return null;

    let day;
    let month;
    if (numericOrder === 'dmy') {
      day = a;
      month = b;
    } else if (numericOrder === 'mdy') {
      month = a;
      day = b;
    } else if (a === b) {
      day = a;
      month = b;
    } else if (a > 12 && b <= 12) {
      day = a;
      month = b;
    } else if (b > 12 && a <= 12) {
      month = a;
      day = b;
    } else if (a <= 12 && b <= 12 && ambiguityFallback) {
      if (ambiguityFallback === 'mdy') {
        month = a;
        day = b;
      } else {
        day = a;
        month = b;
      }
    } else {
      return null;
    }
    return makeUtcDate(year, month, day);
  }

  return null;
}

const DATE_TOKEN_RE = new RegExp(
  [
    '\\b\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}\\b',
    `\\b\\d{1,2}(?:st|nd|rd|th)?[\\s]+${NON_CAPTURING_MONTH}\\.?,?[\\s]+(?:\\d{4}|\\d{2})\\b`,
    `\\b${NON_CAPTURING_MONTH}\\.?[\\s]+\\d{1,2}(?:st|nd|rd|th)?,?[\\s]+(?:\\d{4}|\\d{2})\\b`,
    '\\b\\d{1,2}[/.-]\\d{1,2}[/.-]\\d{2,4}\\b',
  ].join('|'),
  'gi',
);

/** Finds the first date-like token in a piece of text. */
function extractDateToken(text, options = {}) {
  const source = String(text || '');
  DATE_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = DATE_TOKEN_RE.exec(source)) !== null) {
    const parsed = parseFlexibleDate(match[0], options);
    if (parsed) return parsed;
    if (match[0].length === 0) DATE_TOKEN_RE.lastIndex += 1;
  }
  return null;
}

const SUBSCRIPTION_SIGNAL_RE =
  /\b(subscription|subscribed|membership|renews?|renewal|recurring|billing\s+cycle|next\s+billing|next\s+payment|billed\s+(?:monthly|annually|yearly|quarterly)|monthly\s+plan|annual\s+plan|per\s+(?:month|year|quarter)|\/\s*(?:mo|month|yr|year|quarter)|invoice)\b/i;

const MONEY_TOKEN_RE =
  /(US\$|₹|Rs\.?|INR|USD|EUR|€|£|GBP|\$)\s*(\d[\d,]*(?:\.\d{1,2})?)|\b(\d[\d,]*(?:\.\d{1,2})?)\s*(INR|USD|EUR|GBP|₹)/gi;

const CURRENCY_CODES = {
  '₹': 'INR',
  rs: 'INR',
  'rs.': 'INR',
  inr: 'INR',
  $: 'USD',
  us$: 'USD',
  usd: 'USD',
  '€': 'EUR',
  eur: 'EUR',
  '£': 'GBP',
  gbp: 'GBP',
};

const TOTAL_LABEL_RE =
  /(?:\b(?:grand\s+total|total(?:\s+(?:charged|due|amount|paid|billed))?)(?:\s*\([^)]*\)|\s+incl(?:uding|uded)?\.?\s+(?:tax|gst|vat))?|\bamount\s+(?:paid|charged|due|billed)|\byou\s+(?:paid|were\s+charged)|\bcharged|\binvoice\s+total|\border\s+total|\bplan\s+price|\bsubscription\s+(?:price|fee|cost)|\bprice|\bcosts?|\bbilled(?:\s+at)?|\bpayment\s+of|\brenews?\s+(?:at|for))\s*(?:is|of|was)?\s*[:\-]?\s*$/i;

const PENALTY_LINE_RE = /\b(subtotal|tax|gst|vat|discount|savings?|credit|refund|previous|balance|coupon|promo)\b/i;

const INCLUSIVE_TAX_RE = /\b(?:incl(?:uding|uded)?|inclusive|inc)\b|\btax\s+included\b/i;

function parseMoneyNumber(raw) {
  const numeric = Number(String(raw).replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric <= 0 || numeric > MAX_COST) return null;
  return round2(numeric);
}

/**
 * Extracts the charged amount, preferring totals and avoiding tax/discount
 * lines. Returns `{ amount, currency, raw }` or null.
 */
function extractAmount(text) {
  const source = String(text || '');
  const tokens = [];
  MONEY_TOKEN_RE.lastIndex = 0;
  let match;
  while ((match = MONEY_TOKEN_RE.exec(source)) !== null) {
    const marker = (match[1] || match[4] || '').toLowerCase();
    const numberRaw = match[2] || match[3];
    const amount = parseMoneyNumber(numberRaw);
    if (amount === null) continue;
    const lineStart = source.lastIndexOf('\n', match.index - 1) + 1;
    let lineEnd = source.indexOf('\n', match.index);
    if (lineEnd === -1) lineEnd = source.length;
    const line = source.slice(lineStart, lineEnd);
    const before = source.slice(Math.max(lineStart, match.index - 70), match.index);
    const currency = CURRENCY_CODES[marker] || null;

    let score = 0;
    const hasTotalLabel = TOTAL_LABEL_RE.test(before);
    // "Total (incl. tax)" and "Total incl. tax" are totals, not tax lines, so
    // only penalise tax wording when the line is not an inclusive total.
    const inclusiveTotal = hasTotalLabel && INCLUSIVE_TAX_RE.test(line);
    if (hasTotalLabel) score += 10;
    if (PENALTY_LINE_RE.test(line) && !inclusiveTotal) score -= 6;
    if (currency) score += 1;
    tokens.push({ amount, currency, raw: match[0], index: match.index, score });
  }
  if (tokens.length === 0) return null;

  tokens.sort((a, b) => b.score - a.score || a.index - b.index);
  const best = tokens[0];
  return { amount: best.amount, currency: best.currency, raw: best.raw.trim() };
}

/**
 * Detects the billing cycle from wording in the receipt. Returns
 * `{ billingCycle, explicit }`. Defaults to monthly when nothing matches.
 */
function extractBillingCycle(text) {
  const source = String(text || '').toLowerCase();
  let yearly = 0;
  let quarterly = 0;
  let monthly = 0;

  if (/billed\s+annually|bill\s+annually|annual\s+billing/.test(source)) yearly += 4;
  if (/\bannual(?:ly)?\s+(?:plan|subscription|membership|renewal|billing)\b/.test(source)) yearly += 3;
  if (/\bper\s+year\b|\/\s*(?:yr|year)\b/.test(source)) yearly += 3;
  if (/\byearly\b/.test(source)) yearly += 2;
  if (/\bevery\s+(?:12|twelve)\s+months\b/.test(source)) yearly += 2;

  if (/\bquarterly\b/.test(source)) quarterly += 3;
  if (/\bper\s+quarter\b|\/\s*(?:qtr|quarter)\b/.test(source)) quarterly += 3;
  if (/\bevery\s+(?:3|three)\s+months\b/.test(source)) quarterly += 3;

  if (/billed\s+monthly|bill\s+monthly|monthly\s+billing/.test(source)) monthly += 4;
  if (/\bmonthly\s+(?:plan|subscription|membership|renewal)\b/.test(source)) monthly += 3;
  if (/\bper\s+month\b|\/\s*(?:mo|month)\b/.test(source)) monthly += 2;
  if (/\bevery\s+month\b/.test(source)) monthly += 2;
  if (/\bmonthly\b/.test(source)) monthly += 1;

  const ranked = [
    { cycle: 'yearly', score: yearly },
    { cycle: 'quarterly', score: quarterly },
    { cycle: 'monthly', score: monthly },
  ].sort((a, b) => b.score - a.score);
  if (ranked[0].score === 0) return { billingCycle: 'monthly', explicit: false };
  return { billingCycle: ranked[0].cycle, explicit: true };
}

const RENEWAL_LABEL_RE =
  /(?:next\s+(?:billing|payment|charge|renewal)\s+date|next\s+renewal(?:\s+date)?|renews?\s+(?:on|at)|renewal\s+date|valid\s+until|active\s+until|expires?\s+on|expiry\s+date|payment\s+due(?:\s+on)?|due\s+(?:on|date)|next\s+charge(?:\s+on)?)\s*(?:is|:|-)?\s*/gi;

function rollForward(date, cycle, today) {
  const months = CYCLE_MONTHS[cycle] || 1;
  let next = date;
  let guard = 0;
  while (next.getTime() < today.getTime() && guard < 240) {
    next = addMonthsUTC(next, months);
    guard += 1;
  }
  return next;
}

/**
 * Finds the next renewal date stated in the text, or derives it from the
 * receipt date + billing cycle. Returns `{ date, explicit }`.
 */
function extractRenewalDate(text, { billingCycle, referenceDate, today }) {
  const source = String(text || '');
  const cycle = billingCycle || 'monthly';
  RENEWAL_LABEL_RE.lastIndex = 0;
  let match;
  while ((match = RENEWAL_LABEL_RE.exec(source)) !== null) {
    const window = source.slice(match.index + match[0].length, match.index + match[0].length + 60);
    const parsed = extractDateToken(window, { ambiguityFallback: null });
    if (parsed) {
      return { date: rollForward(parsed, cycle, today), explicit: true };
    }
  }

  const base = startOfUTCDay(referenceDate || today);
  const derived = addMonthsUTC(base, CYCLE_MONTHS[cycle] || 1);
  return { date: rollForward(derived, cycle, today), explicit: false };
}

const GENERIC_SENDER_RE =
  /(no-?reply|do-?not-?reply|notifications?|billing|receipts?|invoices?|support|hello|team|mailer|mail|info|accounts?|payments?|paypal|stripe|razorpay|google|microsoft|apple|amazon|github|facebook|meta|twitter|linkedin|updates?|news|admin|service)\b/i;

const GENERIC_LOCAL_RE =
  /^(no-?reply|do-?not-?reply|notifications?|billing|receipts?|invoices?|support|hello|team|mail|info|accounts?|payments?|noreply|service|updates?|news|admin)$/i;

function cleanMerchantCandidate(value) {
  let name = String(value || '')
    .replace(/["']/g, '')
    .replace(/\b(billing|receipts?|invoices?|notifications?|support|team|payments?|updates?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.,;:!?-]+$/g, '')
    .trim();
  if (name.length < 2 || name.length > 60) return null;
  if (GENERIC_SENDER_RE.test(name)) return null;
  return name;
}

function deriveMerchantName({ from, fromEmail, subject, text, messageDate }) {
  const fromDisplay = String(from || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/["']/g, '')
    .trim();
  if (fromDisplay && !fromDisplay.includes('@')) {
    const cleaned = cleanMerchantCandidate(fromDisplay);
    if (cleaned) return cleaned;
  }

  const subjectText = String(subject || '').trim();
  const subjectPatterns = [
    /(?:receipt|invoice|subscription|renewal)\s+(?:from|for)\s+([A-Za-z0-9][A-Za-z0-9&.+ -]{1,40})/i,
    /^your\s+([A-Za-z0-9][A-Za-z0-9&.+ -]{1,40}?)\s+(?:receipt|invoice|subscription|renewal|plan)\b/i,
    /^([A-Za-z0-9][A-Za-z0-9&.+ -]{1,40}?)\s+(?:subscription|renewal)\s+(?:receipt|notice|confirmation|invoice)/i,
  ];
  for (const pattern of subjectPatterns) {
    const match = pattern.exec(subjectText);
    if (match) {
      const cleaned = cleanMerchantCandidate(match[1]);
      if (cleaned) return cleaned;
    }
  }

  const email = String(fromEmail || '');
  const domain = email.includes('@') ? email.split('@')[1].toLowerCase() : '';
  if (domain && !/gmail\.com|googlemail\.com|outlook\.com|hotmail\.com|yahoo\.com|icloud\.com|proton\.me/.test(domain)) {
    const root = domain
      .replace(/^(mail|email|mg|em|e|billing|receipts?|invoices?|notifications?|no-?reply)\./i, '')
      .split('.')[0];
    if (root && root.length >= 3 && !GENERIC_LOCAL_RE.test(root) && !GENERIC_SENDER_RE.test(root)) {
      return root.charAt(0).toUpperCase() + root.slice(1);
    }
  }

  if (!subjectText && messageDate) return null;
  return null;
}

function inferCategory(text) {
  const source = String(text || '').toLowerCase();
  if (/\b(vpn|password|security|antivirus|authenticator)\b/.test(source)) return 'Security';
  if (/\b(design|creative|mockup|prototype|ui kit|illustration)\b/.test(source)) return 'Design';
  if (/\b(cloud|hosting|server|storage|database)\b/.test(source)) return 'Cloud';
  if (/\b(analytics|insights|metrics|tracking)\b/.test(source)) return 'Analytics';
  if (/\b(marketing|campaign|newsletter|seo|ads)\b/.test(source)) return 'Marketing';
  if (/\b(chat|meeting|video call|collaboration|email suite|workspace)\b/.test(source)) return 'Communication';
  if (/\b(developer|api|code|repository|deployment|dev tools?)\b/.test(source)) return 'Dev Tools';
  return 'Other';
}

function truncate(value, max) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trim()}…` : text;
}

function confidenceRank(confidence) {
  if (confidence === 'high') return 3;
  if (confidence === 'medium') return 2;
  return 1;
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Extracts a subscription candidate from a receipt or billing email.
 * Returns a candidate object or null when the message is not a receipt.
 */
function parseReceiptEmail(
  { from = '', fromEmail = '', subject = '', text = '', html = '', date = null, source = 'receipt' },
  { now = new Date() } = {},
) {
  const bodyText = normalizeWhitespace(text || htmlToText(html));
  const cleanSubject = normalizeWhitespace(subject);
  if (!bodyText && !cleanSubject) return null;

  const combined = `${cleanSubject}\n${bodyText}`.slice(0, MAX_TEXT_LENGTH);
  const today = startOfUTCDay(now);
  if (!today) return null;

  const service = matchService({ from, fromEmail, subject: cleanSubject, text: bodyText });
  const hasSignal = SUBSCRIPTION_SIGNAL_RE.test(combined);
  if (!service && !hasSignal) return null;

  const amountInfo = extractAmount(combined);
  if (!amountInfo || amountInfo.amount <= 0) return null;

  const cycleInfo = extractBillingCycle(combined);
  const referenceRaw = date ? parseFlexibleDate(date) : null;
  const referenceDate = referenceRaw && referenceRaw.getTime() <= today.getTime() ? referenceRaw : today;

  const renewal = extractRenewalDate(combined, {
    billingCycle: cycleInfo.billingCycle,
    referenceDate,
    today,
  });

  let name;
  let vendor;
  let category;
  let matchKey;
  let confidence;

  if (service) {
    const plan = detectPlan(`${cleanSubject}\n${bodyText.slice(0, 1500)}`, service);
    name = `${service.name}${plan ? ` ${plan}` : ''}`.slice(0, 80);
    vendor = service.vendor;
    category = service.category;
    matchKey = service.key;
    confidence = service.score >= 4 && cycleInfo.explicit ? 'high' : 'medium';
  } else {
    const derived = deriveMerchantName({ from, fromEmail, subject: cleanSubject, text: bodyText });
    if (!derived) return null;
    name = derived.slice(0, 80);
    vendor = derived;
    category = inferCategory(combined);
    matchKey = slugify(derived);
    confidence = cycleInfo.explicit ? 'medium' : 'low';
  }

  const evidenceLine = cleanSubject
    ? `Email: ${truncate(cleanSubject, 84)}`
    : truncate(bodyText.split('\n').find((line) => line.trim()) || 'Pasted receipt', 84);

  return {
    name,
    vendor,
    category,
    cost: amountInfo.amount,
    billingCycle: cycleInfo.billingCycle,
    nextRenewalDate: formatDateOnly(renewal.date),
    seats: 1,
    autoRenew: true,
    status: 'active',
    owner: null,
    notes: '',
    source,
    confidence,
    detectedCurrency: amountInfo.currency,
    evidence: evidenceLine,
    _matchKey: matchKey,
    _explicitDate: renewal.explicit,
    _reference: referenceDate.getTime(),
  };
}

/**
 * Parses an .eml file buffer with mailparser and extracts a receipt candidate.
 */
async function parseEmlReceipt(buffer, { now = new Date(), source = 'receipt' } = {}) {
  let parsed;
  try {
    parsed = await simpleParser(buffer);
  } catch {
    throw new Error('Could not read this .eml file');
  }
  const fromEntry = parsed.from?.value?.[0];
  const fromName = fromEntry?.name || parsed.from?.text || '';
  const fromEmail = fromEntry?.address || '';
  const text = parsed.text || htmlToText(parsed.html || '');
  const subject = parsed.subject || '';
  const date = parsed.date instanceof Date && !Number.isNaN(parsed.date.getTime()) ? parsed.date : null;
  return parseReceiptEmail(
    {
      from: fromName || parsed.from?.text || '',
      fromEmail,
      subject,
      text,
      html: parsed.html || '',
      date,
      source,
    },
    { now },
  );
}

function extractHeaderHints(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const hints = { from: '', fromEmail: '', subject: '' };
  for (let i = 0; i < Math.min(lines.length, 8); i += 1) {
    const fromMatch = /^from:\s*(.+)$/i.exec(lines[i]);
    if (fromMatch && !hints.from) {
      hints.from = fromMatch[1].trim();
      const emailMatch = /<([^>]+)>/.exec(hints.from) || /\b([\w.+-]+@[\w.-]+\.[a-z]{2,})\b/i.exec(hints.from);
      if (emailMatch) hints.fromEmail = emailMatch[1];
    }
    const subjectMatch = /^subject:\s*(.+)$/i.exec(lines[i]);
    if (subjectMatch && !hints.subject) hints.subject = subjectMatch[1].trim();
  }
  return hints;
}

/** Extracts a candidate from pasted receipt or email text. */
function parseReceiptText(text, { now = new Date() } = {}) {
  const normalized = normalizeWhitespace(text);
  if (!normalized) return null;
  const hints = extractHeaderHints(normalized);
  return parseReceiptEmail(
    {
      from: hints.from,
      fromEmail: hints.fromEmail,
      subject: hints.subject,
      text: normalized,
      source: 'receipt',
    },
    { now },
  );
}

function toPublicCandidate(candidate) {
  const { _matchKey, _explicitDate, _reference, ...rest } = candidate;
  if (rest.serviceKey === undefined) {
    rest.serviceKey =
      _matchKey && !String(_matchKey).startsWith('custom:') ? String(_matchKey) : null;
  }
  return rest;
}

/**
 * Merges candidates for the same service, keeping the most reliable one:
 * explicit renewal dates win, then the most recent reference date.
 */
function dedupeCandidates(candidates) {
  const best = new Map();
  for (const candidate of candidates) {
    if (!candidate) continue;
    const key = candidate._matchKey || slugify(candidate.name);
    const current = best.get(key);
    if (!current) {
      best.set(key, candidate);
      continue;
    }
    const better =
      (candidate._explicitDate && !current._explicitDate) ||
      (candidate._explicitDate === current._explicitDate &&
        (candidate._reference > current._reference ||
          (candidate._reference === current._reference &&
            confidenceRank(candidate.confidence) > confidenceRank(current.confidence))));
    if (better) best.set(key, candidate);
  }
  return [...best.values()]
    .sort(
      (a, b) =>
        confidenceRank(b.confidence) - confidenceRank(a.confidence) ||
        a.name.localeCompare(b.name),
    )
    .map(toPublicCandidate);
}

/** Extracts and dedupes candidates from a list of parsed email-like objects. */
function discoverFromEmails(emails, { now = new Date(), source = 'gmail' } = {}) {
  const candidates = [];
  for (const email of emails.slice(0, MAX_SCAN_MESSAGES)) {
    const candidate = parseReceiptEmail({ ...email, source }, { now });
    if (candidate) candidates.push(candidate);
  }
  return dedupeCandidates(candidates);
}

module.exports = {
  htmlToText,
  parseFlexibleDate,
  extractDateToken,
  extractAmount,
  extractBillingCycle,
  extractRenewalDate,
  parseReceiptEmail,
  parseEmlReceipt,
  parseReceiptText,
  dedupeCandidates,
  discoverFromEmails,
  toPublicCandidate,
  slugify,
  inferCategory,
};
