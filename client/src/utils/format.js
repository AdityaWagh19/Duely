const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MONEY_LOCALES = {
  INR: 'en-IN',
  USD: 'en-US',
  EUR: 'en-US',
};

/**
 * Formats an amount in major units using the account's display currency.
 * Whole amounts omit the fraction; fractional amounts show exactly 2 digits.
 */
export function formatMoney(amount, currency = 'INR') {
  const value = Number(amount);
  if (!Number.isFinite(value)) return 'N/A';
  const code = Object.prototype.hasOwnProperty.call(MONEY_LOCALES, currency) ? currency : 'INR';
  const whole = Math.abs(value - Math.round(value)) < 1e-9;
  return new Intl.NumberFormat(MONEY_LOCALES[code], {
    style: 'currency',
    currency: code,
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Formats a date-only string (YYYY-MM-DD) without local-time Date parsing,
 * so the displayed calendar day never shifts across time zones.
 */
export function formatDateOnly(value) {
  if (typeof value !== 'string') return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const month = MONTHS_SHORT[Number(match[2]) - 1];
  if (!month) return value;
  return `${Number(match[3])} ${month} ${match[1]}`;
}

/** Formats a full date (UTC) like "Saturday, 19 December 2026". */
export function formatLongDate(date = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return '';
  return `${WEEKDAYS_LONG[value.getUTCDay()]}, ${value.getUTCDate()} ${MONTHS_LONG[value.getUTCMonth()]} ${value.getUTCFullYear()}`;
}

/** Formats an ISO timestamp into a readable local date-time. */
export function formatDateTime(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(date);
}

/** Formats a percentage value with at most 2 decimal places. */
export function formatPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '0';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(number);
}

/** Validates a strict YYYY-MM-DD string as a real calendar date. */
export function isValidDateOnly(value) {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Whole UTC days from today to a YYYY-MM-DD date (negative when in the past).
 * Returns null for invalid input.
 */
export function daysUntilDateOnly(value, now = new Date()) {
  if (!isValidDateOnly(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const target = Date.UTC(year, month - 1, day);
  return Math.round((target - today) / 86_400_000);
}

/** Relative label for an upcoming renewal's daysUntil value. */
export function relativeDueLabel(daysUntil) {
  const days = Number(daysUntil);
  if (!Number.isFinite(days)) return '';
  if (days < 0) return 'Overdue';
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${Math.round(days)} days`;
}

/** Up to two initials from a display name. */
export function initials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] || '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return `${first}${last}`.toUpperCase() || '?';
}
