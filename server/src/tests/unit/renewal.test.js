const { buildRenewalMessage, rollRenewalDate } = require('../../services/renewal.service');
const { parseDateOnly, formatDateOnly } = require('../../utils/dates');

function date(value) {
  const parsed = parseDateOnly(value);
  if (!parsed) throw new Error(`Invalid test date: ${value}`);
  return parsed;
}

describe('renewal message wording', () => {
  it.each([
    [{ name: 'Figma', autoRenew: true }, 0, 'Figma renews today'],
    [{ name: 'Figma', autoRenew: true }, 1, 'Figma renews tomorrow'],
    [{ name: 'Figma', autoRenew: true }, 3, 'Figma renews in 3 days'],
    [{ name: 'Figma', autoRenew: true }, 15, 'Figma renews in 15 days'],
    [{ name: 'GitHub', autoRenew: false }, 0, 'GitHub expires today'],
    [{ name: 'GitHub', autoRenew: false }, 1, 'GitHub expires tomorrow'],
    [{ name: 'GitHub', autoRenew: false }, 4, 'GitHub expires in 4 days'],
  ])('formats %o with %i days left as "%s"', (subscription, daysUntil, expected) => {
    expect(buildRenewalMessage(subscription, daysUntil)).toBe(expected);
  });
});

describe('rollRenewalDate', () => {
  it('leaves dates on or after today unchanged', () => {
    const today = date('2026-06-10');
    expect(formatDateOnly(rollRenewalDate(date('2026-06-10'), 'monthly', today))).toBe('2026-06-10');
    expect(formatDateOnly(rollRenewalDate(date('2026-07-01'), 'monthly', today))).toBe('2026-07-01');
  });

  it('clamps month-end dates (Jan 31 -> Feb 28 in a non-leap year)', () => {
    const rolled = rollRenewalDate(date('2026-01-31'), 'monthly', date('2026-02-01'));
    expect(formatDateOnly(rolled)).toBe('2026-02-28');
  });

  it('clamps to Feb 29 in a leap year', () => {
    const rolled = rollRenewalDate(date('2028-01-31'), 'monthly', date('2028-02-01'));
    expect(formatDateOnly(rolled)).toBe('2028-02-29');
  });

  it('does not keep an original-day anchor after clamping', () => {
    // Jan 31 -> Feb 28 -> Mar 28 (not Mar 31) when today is in March.
    const rolled = rollRenewalDate(date('2026-01-31'), 'monthly', date('2026-03-01'));
    expect(formatDateOnly(rolled)).toBe('2026-03-28');
  });

  it('rolls forward through multiple missed monthly cycles', () => {
    const rolled = rollRenewalDate(date('2026-01-15'), 'monthly', date('2026-04-20'));
    expect(formatDateOnly(rolled)).toBe('2026-05-15');
  });

  it('rolls quarterly and yearly cycles', () => {
    expect(
      formatDateOnly(rollRenewalDate(date('2026-01-31'), 'quarterly', date('2026-02-01'))),
    ).toBe('2026-04-30');
    expect(
      formatDateOnly(rollRenewalDate(date('2025-06-01'), 'yearly', date('2026-12-19'))),
    ).toBe('2027-06-01');
  });

  it('lands on today when a cycle boundary matches today', () => {
    const rolled = rollRenewalDate(date('2026-02-15'), 'monthly', date('2026-06-15'));
    expect(formatDateOnly(rolled)).toBe('2026-06-15');
  });
});
