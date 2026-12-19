import { describe, expect, it } from 'vitest';
import {
  daysUntilDateOnly,
  formatDateOnly,
  formatDateTime,
  formatLongDate,
  formatMoney,
  formatPercent,
  initials,
  isValidDateOnly,
  relativeDueLabel,
} from '../utils/format';

describe('formatMoney', () => {
  it('formats whole amounts without trailing zeros per currency', () => {
    expect(formatMoney(4200, 'INR')).toBe('₹4,200');
    expect(formatMoney(5400.5, 'USD')).toBe('$5,400.50');
    expect(formatMoney(1200, 'USD')).toBe('$1,200');
    expect(formatMoney(1200, 'EUR')).toBe('€1,200');
    expect(formatMoney(0, 'INR')).toBe('₹0');
  });

  it('uses two fraction digits for fractional amounts', () => {
    expect(formatMoney(999.99, 'INR')).toBe('₹999.99');
    expect(formatMoney(1234.5, 'INR')).toBe('₹1,234.50');
    expect(formatMoney(99.9, 'EUR')).toBe('€99.90');
  });

  it('falls back gracefully for invalid amounts and unknown currencies', () => {
    expect(formatMoney(null, 'INR')).toBe('₹0');
    expect(formatMoney(undefined, 'USD')).toBe('N/A');
    expect(formatMoney('not-a-number', 'INR')).toBe('N/A');
    expect(formatMoney(100, 'XYZ')).toBe('₹100');
  });
});

describe('formatDateOnly', () => {
  it('formats YYYY-MM-DD without timezone parsing', () => {
    expect(formatDateOnly('2026-12-22')).toBe('22 Dec 2026');
    expect(formatDateOnly('2026-01-05')).toBe('5 Jan 2026');
    expect(formatDateOnly('2027-07-04')).toBe('4 Jul 2027');
  });

  it('returns the original value for malformed dates and empty string for non-strings', () => {
    expect(formatDateOnly('2026-13-01')).toBe('2026-13-01');
    expect(formatDateOnly('22/12/2026')).toBe('22/12/2026');
    expect(formatDateOnly('')).toBe('');
    expect(formatDateOnly(null)).toBe('');
    expect(formatDateOnly(undefined)).toBe('');
  });
});

describe('formatLongDate', () => {
  it('formats UTC dates like the dashboard subtitle', () => {
    expect(formatLongDate(new Date('2026-12-19T00:00:00.000Z'))).toBe('Saturday, 19 December 2026');
    expect(formatLongDate(new Date('2027-01-01T23:59:00.000Z'))).toBe('Friday, 1 January 2027');
  });

  it('returns an empty string for invalid dates', () => {
    expect(formatLongDate('not-a-date')).toBe('');
  });
});

describe('formatDateTime', () => {
  it('returns empty string for missing or invalid values', () => {
    expect(formatDateTime(null)).toBe('');
    expect(formatDateTime('')).toBe('');
    expect(formatDateTime('not-a-date')).toBe('');
  });

  it('formats a valid ISO timestamp', () => {
    expect(formatDateTime('2026-12-19T10:05:00.000Z')).toMatch(/2026/);
    expect(formatDateTime('2026-12-19T10:05:00.000Z')).toMatch(/10:05/);
  });
});

describe('relativeDueLabel', () => {
  it('labels today, tomorrow, later days and overdue', () => {
    expect(relativeDueLabel(0)).toBe('Today');
    expect(relativeDueLabel(1)).toBe('Tomorrow');
    expect(relativeDueLabel(2)).toBe('In 2 days');
    expect(relativeDueLabel(30)).toBe('In 30 days');
    expect(relativeDueLabel(-1)).toBe('Overdue');
  });

  it('returns an empty string for non-numeric input', () => {
    expect(relativeDueLabel(undefined)).toBe('');
    expect(relativeDueLabel('abc')).toBe('');
  });
});

describe('formatPercent', () => {
  it('formats percentages with up to two decimals', () => {
    expect(formatPercent(90)).toBe('90');
    expect(formatPercent(140.02)).toBe('140.02');
    expect(formatPercent(83.3333)).toBe('83.33');
    expect(formatPercent('not-a-number')).toBe('0');
  });
});

describe('isValidDateOnly', () => {
  it('accepts real YYYY-MM-DD calendar dates', () => {
    expect(isValidDateOnly('2026-12-19')).toBe(true);
    expect(isValidDateOnly('2024-02-29')).toBe(true);
    expect(isValidDateOnly('2027-01-01')).toBe(true);
  });

  it('rejects malformed, impossible and non-string dates', () => {
    expect(isValidDateOnly('2026-02-29')).toBe(false);
    expect(isValidDateOnly('2026-13-01')).toBe(false);
    expect(isValidDateOnly('2026-00-10')).toBe(false);
    expect(isValidDateOnly('2026-1-5')).toBe(false);
    expect(isValidDateOnly('19/12/2026')).toBe(false);
    expect(isValidDateOnly('')).toBe(false);
    expect(isValidDateOnly(null)).toBe(false);
    expect(isValidDateOnly(20261219)).toBe(false);
  });
});

describe('daysUntilDateOnly', () => {
  const now = new Date('2026-12-19T10:30:00.000Z');

  it('counts whole UTC days from today', () => {
    expect(daysUntilDateOnly('2026-12-19', now)).toBe(0);
    expect(daysUntilDateOnly('2026-12-20', now)).toBe(1);
    expect(daysUntilDateOnly('2026-12-22', now)).toBe(3);
    expect(daysUntilDateOnly('2027-01-02', now)).toBe(14);
    expect(daysUntilDateOnly('2026-12-18', now)).toBe(-1);
  });

  it('returns null for invalid dates', () => {
    expect(daysUntilDateOnly('not-a-date', now)).toBeNull();
    expect(daysUntilDateOnly('2026-02-30', now)).toBeNull();
  });
});

describe('initials', () => {
  it('extracts up to two initials', () => {
    expect(initials('Priya Sharma')).toBe('PS');
    expect(initials('priya')).toBe('P');
    expect(initials('Priya Devi Sharma')).toBe('PS');
    expect(initials('  ')).toBe('?');
    expect(initials(null)).toBe('?');
  });
});
