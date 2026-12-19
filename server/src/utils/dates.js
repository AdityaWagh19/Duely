const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function isValidDate(value) {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

/**
 * Parses a strict `YYYY-MM-DD` string into a Date at UTC midnight.
 * Returns null for malformed strings or impossible calendar dates (e.g. 2027-02-30).
 */
function parseDateOnly(value) {
  if (typeof value !== 'string') return null;
  const match = DATE_ONLY_RE.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return null;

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

/** Returns a new Date at 00:00:00.000 UTC for the UTC calendar day of `input`. */
function startOfUTCDay(input = new Date()) {
  if (input === null || input === undefined || input === '') return null;
  const date = input instanceof Date ? input : new Date(input);
  if (!isValidDate(date)) return null;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Formats a Date (or parseable value) as `YYYY-MM-DD` using its UTC parts. */
function formatDateOnly(value) {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  if (!isValidDate(date)) return null;
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function addDaysUTC(date, days) {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function daysInMonthUTC(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * Adds calendar months in UTC, clamping the day to the end of the target month.
 * Jan 31 + 1 month = Feb 28 (or Feb 29 in a leap year). Time-of-day is preserved.
 * Independent of the host machine's local time zone.
 */
function addMonthsUTC(input, months) {
  const date = input instanceof Date ? input : new Date(input);
  if (!isValidDate(date)) throw new TypeError('addMonthsUTC expects a valid date');

  const year = date.getUTCFullYear();
  const monthIndex = date.getUTCMonth();
  const day = date.getUTCDate();

  const totalMonths = monthIndex + months;
  const targetYear = year + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const clampedDay = Math.min(day, daysInMonthUTC(targetYear, targetMonth));

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

/** Whole UTC calendar days from `earlier` to `later` (negative if later < earlier). */
function diffInDaysUTC(later, earlier) {
  const a = startOfUTCDay(later).getTime();
  const b = startOfUTCDay(earlier).getTime();
  return Math.round((a - b) / MS_PER_DAY);
}

function todayStringUTC(now = new Date()) {
  return formatDateOnly(startOfUTCDay(now));
}

module.exports = {
  MS_PER_DAY,
  parseDateOnly,
  startOfUTCDay,
  formatDateOnly,
  addDaysUTC,
  daysInMonthUTC,
  addMonthsUTC,
  diffInDaysUTC,
  todayStringUTC,
};
