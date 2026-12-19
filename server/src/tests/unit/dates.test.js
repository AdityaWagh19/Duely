const {
  parseDateOnly,
  startOfUTCDay,
  formatDateOnly,
  addDaysUTC,
  daysInMonthUTC,
  addMonthsUTC,
  diffInDaysUTC,
  todayStringUTC,
} = require('../../utils/dates');

const iso = (date) => (date ? date.toISOString() : date);

describe('UTC date utilities', () => {
  describe('parseDateOnly', () => {
    it('parses valid YYYY-MM-DD strings to UTC midnight', () => {
      expect(iso(parseDateOnly('2027-01-15'))).toBe('2027-01-15T00:00:00.000Z');
      expect(iso(parseDateOnly('2028-02-29'))).toBe('2028-02-29T00:00:00.000Z');
      expect(iso(parseDateOnly(' 2026-12-31 '))).toBe('2026-12-31T00:00:00.000Z');
    });

    it('rejects malformed strings and impossible calendar dates', () => {
      const invalid = [
        '2027-02-30',
        '2027-02-29',
        '2027-13-01',
        '2027-00-10',
        '2027-04-31',
        '15-01-2027',
        '2027-1-5',
        '2027/01/15',
        '2027-01-15T00:00:00Z',
        '',
        null,
        undefined,
        20270115,
      ];
      for (const value of invalid) {
        expect(parseDateOnly(value)).toBeNull();
      }
    });
  });

  describe('formatDateOnly', () => {
    it('formats using UTC parts regardless of time of day', () => {
      expect(formatDateOnly(new Date('2027-01-15T00:00:00.000Z'))).toBe('2027-01-15');
      expect(formatDateOnly(new Date('2027-01-15T23:59:59.999Z'))).toBe('2027-01-15');
      expect(formatDateOnly(parseDateOnly('2026-12-31'))).toBe('2026-12-31');
    });

    it('round-trips with parseDateOnly', () => {
      for (const value of ['2027-01-01', '2027-12-31', '2028-02-29', '2026-06-15']) {
        expect(formatDateOnly(parseDateOnly(value))).toBe(value);
      }
    });

    it('returns null for invalid input', () => {
      expect(formatDateOnly('not-a-date')).toBeNull();
      expect(formatDateOnly(null)).toBeNull();
    });
  });

  describe('startOfUTCDay', () => {
    it('strips the time component in UTC', () => {
      expect(iso(startOfUTCDay(new Date('2027-03-10T18:45:12.345Z')))).toBe('2027-03-10T00:00:00.000Z');
      expect(iso(startOfUTCDay(new Date('2027-03-10T00:00:00.000Z')))).toBe('2027-03-10T00:00:00.000Z');
    });

    it('returns null for invalid dates', () => {
      expect(startOfUTCDay(new Date('nope'))).toBeNull();
    });
  });

  describe('addDaysUTC', () => {
    it('adds days across month, year and leap boundaries', () => {
      expect(formatDateOnly(addDaysUTC(parseDateOnly('2027-02-28'), 1))).toBe('2027-03-01');
      expect(formatDateOnly(addDaysUTC(parseDateOnly('2028-02-28'), 1))).toBe('2028-02-29');
      expect(formatDateOnly(addDaysUTC(parseDateOnly('2026-12-31'), 1))).toBe('2027-01-01');
      expect(formatDateOnly(addDaysUTC(parseDateOnly('2027-01-01'), -1))).toBe('2026-12-31');
      expect(formatDateOnly(addDaysUTC(parseDateOnly('2027-01-01'), 30))).toBe('2027-01-31');
    });
  });

  describe('addMonthsUTC', () => {
    it('clamps month-end dates (non-leap February)', () => {
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2027-01-31'), 1))).toBe('2027-02-28');
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2027-03-31'), 1))).toBe('2027-04-30');
    });

    it('clamps month-end dates (leap-year February)', () => {
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2028-01-31'), 1))).toBe('2028-02-29');
    });

    it('does not restore the original day after clamping', () => {
      const feb = addMonthsUTC(parseDateOnly('2027-01-31'), 1);
      expect(formatDateOnly(addMonthsUTC(feb, 1))).toBe('2027-03-28');
    });

    it('keeps the day when the target month has it (including multi-month jumps)', () => {
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2027-01-31'), 2))).toBe('2027-03-31');
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2027-01-15'), 3))).toBe('2027-04-15');
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2027-12-15'), 1))).toBe('2028-01-15');
      expect(formatDateOnly(addMonthsUTC(parseDateOnly('2027-01-15'), 12))).toBe('2028-01-15');
    });

    it('rolls multiple missed monthly cycles until the date reaches today', () => {
      const today = parseDateOnly('2027-05-10');
      let date = parseDateOnly('2026-12-31');
      let steps = 0;
      while (date < today) {
        date = addMonthsUTC(date, 1);
        steps += 1;
      }
      expect(steps).toBe(5); // Dec 31 -> Jan 31 -> Feb 28 -> Mar 28 -> Apr 28 -> May 28
      expect(formatDateOnly(date)).toBe('2027-05-28');
    });

    it('preserves UTC midnight and does not mutate its input', () => {
      const input = parseDateOnly('2027-01-31');
      const result = addMonthsUTC(input, 1);
      expect(iso(result)).toBe('2027-02-28T00:00:00.000Z');
      expect(iso(input)).toBe('2027-01-31T00:00:00.000Z');
    });
  });

  describe('diffInDaysUTC', () => {
    it('computes whole UTC day differences', () => {
      const today = parseDateOnly('2027-01-15');
      expect(diffInDaysUTC(parseDateOnly('2027-01-15'), today)).toBe(0);
      expect(diffInDaysUTC(new Date('2027-01-15T23:59:59Z'), new Date('2027-01-15T00:00:01Z'))).toBe(0);
      expect(diffInDaysUTC(parseDateOnly('2027-01-18'), today)).toBe(3);
      expect(diffInDaysUTC(parseDateOnly('2027-01-10'), today)).toBe(-5);
      expect(diffInDaysUTC(parseDateOnly('2027-01-01'), parseDateOnly('2026-12-31'))).toBe(1);
      expect(diffInDaysUTC(parseDateOnly('2028-03-01'), parseDateOnly('2028-02-28'))).toBe(2);
    });
  });

  describe('misc helpers', () => {
    it('reports days in month including leap years', () => {
      expect(daysInMonthUTC(2027, 1)).toBe(28);
      expect(daysInMonthUTC(2028, 1)).toBe(29);
      expect(daysInMonthUTC(2027, 11)).toBe(31);
    });

    it('formats today as YYYY-MM-DD in UTC', () => {
      expect(todayStringUTC(new Date('2027-06-01T23:30:00.000Z'))).toBe('2027-06-01');
    });
  });
});
