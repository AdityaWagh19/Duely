const { CYCLE_MONTHS, roundTo, round2, toMonthly, classifyBudget } = require('../../utils/money');

describe('money utilities', () => {
  describe('toMonthly', () => {
    it('normalizes each billing cycle to its monthly equivalent', () => {
      expect(toMonthly(1200, 'monthly')).toBe(1200);
      expect(toMonthly(300, 'quarterly')).toBe(100);
      expect(toMonthly(1200, 'yearly')).toBe(100);
      expect(CYCLE_MONTHS).toEqual({ monthly: 1, quarterly: 3, yearly: 12 });
    });

    it('handles zero and decimal costs without rounding during normalization', () => {
      expect(toMonthly(0, 'yearly')).toBe(0);
      expect(toMonthly(100, 'quarterly')).toBeCloseTo(33.3333333333, 10);
      expect(toMonthly(100, 'yearly')).toBeCloseTo(8.3333333333, 10);
    });

    it('throws for unknown billing cycles', () => {
      expect(() => toMonthly(100, 'weekly')).toThrow('Unknown billing cycle');
    });
  });

  describe('round2 / roundTo', () => {
    it('rounds to two decimals', () => {
      expect(round2(1.234)).toBe(1.23);
      expect(round2(1.235)).toBe(1.24);
      expect(round2(100)).toBe(100);
      expect(round2(100 / 3)).toBe(33.33);
      expect(round2(0)).toBe(0);
    });

    it('rounds to arbitrary decimal precision', () => {
      expect(roundTo(0.1234567, 4)).toBe(0.1235);
      expect(roundTo(0.7999999999999999, 6)).toBe(0.8);
    });
  });

  describe('classifyBudget', () => {
    const classify = (spend, limit) => classifyBudget(spend, limit).status;

    it('classifies below 80% as ok', () => {
      expect(classify(0, 1000)).toBe('ok');
      expect(classify(100, 1000)).toBe('ok');
      expect(classify(799, 1000)).toBe('ok');
      expect(classify(79.9, 100)).toBe('ok');
    });

    it('classifies 80% through 100% inclusive as warning', () => {
      expect(classify(800, 1000)).toBe('warning');
      expect(classify(80, 100)).toBe('warning');
      expect(classify(850, 1000)).toBe('warning');
      expect(classify(1000, 1000)).toBe('warning');
      expect(classify(100, 100)).toBe('warning');
      expect(classifyBudget(100, 100)).toMatchObject({ status: 'warning', ratio: 1, percentUsed: 100 });
    });

    it('classifies above 100% as exceeded', () => {
      expect(classify(1000.01, 1000)).toBe('exceeded');
      expect(classify(100.01, 100)).toBe('exceeded');
      expect(classify(1500, 1000)).toBe('exceeded');
      expect(classifyBudget(100.01, 100)).toMatchObject({
        status: 'exceeded',
        ratio: 1.0001,
        percentUsed: 100.01,
      });
    });

    it('guards against floating-point noise at the 80% boundary', () => {
      // 2.4 / 3 === 0.7999999999999999 in IEEE-754 arithmetic.
      expect(2.4 / 3).toBeLessThan(0.8);
      expect(classifyBudget(2.4, 3).status).toBe('warning');
    });

    it('rounds percentUsed to two decimals', () => {
      expect(classifyBudget(100, 300).percentUsed).toBe(33.33);
      expect(classifyBudget(200, 300).percentUsed).toBe(66.67);
    });
  });
});
