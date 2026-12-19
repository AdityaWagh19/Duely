import { describe, expect, it } from 'vitest';
import {
  buildSubscriptionPayload,
  subscriptionToFormValues,
  validateSubscriptionForm,
} from '../utils/subscription';

function validValues(overrides = {}) {
  return {
    name: 'GitHub Team',
    vendor: 'GitHub',
    category: 'Dev Tools',
    cost: '4200',
    billingCycle: 'monthly',
    nextRenewalDate: '2027-01-15',
    seats: '5',
    status: 'active',
    autoRenew: true,
    owner: 'Priya',
    notes: 'Team plan',
    ...overrides,
  };
}

describe('subscriptionToFormValues', () => {
  it('returns sensible defaults for a new subscription', () => {
    expect(subscriptionToFormValues(null)).toEqual({
      name: '',
      vendor: '',
      category: '',
      cost: '',
      billingCycle: 'monthly',
      nextRenewalDate: '',
      seats: '1',
      status: 'active',
      autoRenew: true,
      owner: '',
      notes: '',
    });
  });

  it('maps an API subscription into string form values', () => {
    expect(
      subscriptionToFormValues({
        id: 'abc',
        name: 'Figma',
        vendor: 'Figma Inc',
        category: 'Design',
        cost: 1500.5,
        billingCycle: 'yearly',
        nextRenewalDate: '2027-03-01',
        seats: 10,
        status: 'paused',
        autoRenew: false,
        owner: null,
        notes: null,
        monthlyCost: 125.04,
      }),
    ).toEqual({
      name: 'Figma',
      vendor: 'Figma Inc',
      category: 'Design',
      cost: '1500.5',
      billingCycle: 'yearly',
      nextRenewalDate: '2027-03-01',
      seats: '10',
      status: 'paused',
      autoRenew: false,
      owner: '',
      notes: '',
    });
  });

  it('handles a subscription with zero cost and missing fields', () => {
    const values = subscriptionToFormValues({ name: 'Free tool', cost: 0 });
    expect(values.cost).toBe('0');
    expect(values.seats).toBe('1');
    expect(values.billingCycle).toBe('monthly');
    expect(values.status).toBe('active');
    expect(values.autoRenew).toBe(false);
    expect(values.category).toBe('');
  });
});

describe('validateSubscriptionForm', () => {
  it('accepts a complete valid form', () => {
    expect(validateSubscriptionForm(validValues())).toEqual({});
  });

  it('accepts minimal optional fields and a zero cost', () => {
    expect(
      validateSubscriptionForm(
        validValues({ vendor: '', cost: '0', seats: '', owner: '', notes: '' }),
      ),
    ).toEqual({});
  });

  it('accepts boundary values for limits', () => {
    expect(
      validateSubscriptionForm(
        validValues({
          name: 'a'.repeat(80),
          vendor: 'v'.repeat(80),
          cost: '1000000000',
          nextRenewalDate: '2024-02-29',
          seats: '10000',
          owner: 'o'.repeat(80),
          notes: 'n'.repeat(500),
        }),
      ),
    ).toEqual({});
  });

  it('requires name, category, cost and renewal date', () => {
    const errors = validateSubscriptionForm(
      validValues({ name: '   ', category: '', cost: '', nextRenewalDate: '' }),
    );
    expect(Object.keys(errors).sort()).toEqual(['category', 'cost', 'name', 'nextRenewalDate']);
    expect(errors.name).toBe('Name is required.');
    expect(errors.category).toBe('Choose a category.');
    expect(errors.cost).toBe('Cost is required.');
    expect(errors.nextRenewalDate).toBe('Next renewal date is required.');
  });

  it('rejects over-long text fields', () => {
    const errors = validateSubscriptionForm(
      validValues({
        name: 'a'.repeat(81),
        vendor: 'v'.repeat(81),
        owner: 'o'.repeat(81),
        notes: 'n'.repeat(501),
      }),
    );
    expect(errors.name).toBe('Name must be at most 80 characters.');
    expect(errors.vendor).toBe('Vendor must be at most 80 characters.');
    expect(errors.owner).toBe('Owner must be at most 80 characters.');
    expect(errors.notes).toBe('Notes must be at most 500 characters.');
  });

  it('rejects invalid cost values', () => {
    expect(validateSubscriptionForm(validValues({ cost: 'abc' })).cost).toBe(
      'Enter a valid amount.',
    );
    expect(validateSubscriptionForm(validValues({ cost: '-1' })).cost).toBe(
      'Cost cannot be negative.',
    );
    expect(validateSubscriptionForm(validValues({ cost: '1000000000.01' })).cost).toBe(
      'Cost must be at most 1,000,000,000.',
    );
  });

  it('rejects invalid category, billing cycle and status', () => {
    const errors = validateSubscriptionForm(
      validValues({ category: 'Hardware', billingCycle: 'weekly', status: 'archived' }),
    );
    expect(errors.category).toBe('Choose a category.');
    expect(errors.billingCycle).toBe('Choose a billing cycle.');
    expect(errors.status).toBe('Choose a status.');
  });

  it('rejects malformed and impossible date-only values', () => {
    for (const value of ['2026-02-30', '2026-13-01', '15/01/2027', '2026-1-5']) {
      expect(validateSubscriptionForm(validValues({ nextRenewalDate: value })).nextRenewalDate).toBe(
        'Use a valid date in YYYY-MM-DD format.',
      );
    }
  });

  it('validates seats only when provided', () => {
    for (const value of ['0', '1.5', '10001', 'abc', '-2']) {
      expect(validateSubscriptionForm(validValues({ seats: value })).seats).toBe(
        'Seats must be a whole number from 1 to 10,000.',
      );
    }
    expect(validateSubscriptionForm(validValues({ seats: '1' })).seats).toBeUndefined();
    expect(validateSubscriptionForm(validValues({ seats: '  ' })).seats).toBeUndefined();
  });
});

describe('buildSubscriptionPayload', () => {
  it('trims text, converts numbers and nullifies empty optional fields', () => {
    expect(
      buildSubscriptionPayload({
        name: '  GitHub Team  ',
        vendor: '  GitHub ',
        category: 'Dev Tools',
        cost: ' 4200.50 ',
        billingCycle: 'monthly',
        nextRenewalDate: ' 2027-01-15 ',
        seats: '5',
        status: 'active',
        autoRenew: true,
        owner: '  Priya ',
        notes: '  Team plan  ',
      }),
    ).toEqual({
      name: 'GitHub Team',
      vendor: 'GitHub',
      category: 'Dev Tools',
      cost: 4200.5,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-15',
      seats: 5,
      status: 'active',
      autoRenew: true,
      owner: 'Priya',
      notes: 'Team plan',
    });
  });

  it('uses defaults for optional fields and converts autoRenew to boolean', () => {
    expect(
      buildSubscriptionPayload(
        validValues({ vendor: '  ', seats: '', owner: '   ', notes: '', autoRenew: 0 }),
      ),
    ).toEqual({
      name: 'GitHub Team',
      vendor: null,
      category: 'Dev Tools',
      cost: 4200,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-15',
      seats: 1,
      status: 'active',
      autoRenew: false,
      owner: null,
      notes: null,
    });
  });
});
