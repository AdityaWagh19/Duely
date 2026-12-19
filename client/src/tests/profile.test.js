import { describe, expect, it } from 'vitest';
import {
  buildProfilePayload,
  profileToFormValues,
  validateProfileForm,
} from '../utils/profile';

const USER = {
  id: 'u1',
  name: 'Priya Sharma',
  email: 'priya@example.com',
  currency: 'INR',
  alertDays: 7,
};

function validValues(overrides = {}) {
  return {
    name: 'Priya Sharma',
    currency: 'INR',
    alertDays: '7',
    ...overrides,
  };
}

describe('profileToFormValues', () => {
  it('falls back to defaults without a user', () => {
    expect(profileToFormValues(null)).toEqual({ name: '', currency: 'INR', alertDays: '7' });
  });

  it('maps the user into string form values', () => {
    expect(
      profileToFormValues({ name: 'Aditya', currency: 'USD', alertDays: 14 }),
    ).toEqual({ name: 'Aditya', currency: 'USD', alertDays: '14' });
  });
});

describe('validateProfileForm', () => {
  it('accepts a valid form and boundary values', () => {
    expect(validateProfileForm(validValues())).toEqual({});
    expect(validateProfileForm(validValues({ name: 'Al', alertDays: '1' }))).toEqual({});
    expect(
      validateProfileForm(validValues({ name: 'a'.repeat(60), currency: 'EUR', alertDays: '60' })),
    ).toEqual({});
  });

  it('validates the name length after trimming', () => {
    expect(validateProfileForm(validValues({ name: '   ' })).name).toBe('Name is required.');
    expect(validateProfileForm(validValues({ name: ' A ' })).name).toBe(
      'Name must be at least 2 characters.',
    );
    expect(validateProfileForm(validValues({ name: 'a'.repeat(61) })).name).toBe(
      'Name must be at most 60 characters.',
    );
  });

  it('rejects unknown currencies', () => {
    expect(validateProfileForm(validValues({ currency: 'GBP' })).currency).toBe(
      'Choose a display currency.',
    );
  });

  it('requires an integer alert window between 1 and 60 days', () => {
    expect(validateProfileForm(validValues({ alertDays: '' })).alertDays).toBe(
      'Alert window is required.',
    );
    for (const value of ['0', '61', '7.5', '-3', 'abc']) {
      expect(validateProfileForm(validValues({ alertDays: value })).alertDays).toBe(
        'Alert window must be a whole number from 1 to 60 days.',
      );
    }
  });
});

describe('buildProfilePayload', () => {
  it('returns an empty payload when nothing changed', () => {
    expect(buildProfilePayload(validValues(), USER)).toEqual({});
    expect(
      buildProfilePayload(
        { name: '  Priya Sharma ', currency: 'INR', alertDays: ' 7 ' },
        USER,
      ),
    ).toEqual({});
  });

  it('includes only the changed fields and converts alertDays to a number', () => {
    expect(
      buildProfilePayload(
        { name: '  Aditya Wagh ', currency: 'USD', alertDays: ' 14 ' },
        USER,
      ),
    ).toEqual({ name: 'Aditya Wagh', currency: 'USD', alertDays: 14 });
    expect(buildProfilePayload(validValues({ currency: 'EUR' }), USER)).toEqual({
      currency: 'EUR',
    });
    expect(buildProfilePayload(validValues({ alertDays: '30' }), USER)).toEqual({
      alertDays: 30,
    });
  });

  it('returns no changes when there is no baseline user', () => {
    expect(buildProfilePayload(validValues({ currency: 'USD' }), null)).toEqual({});
  });
});
