import { CURRENCIES } from './constants';

export function profileToFormValues(user) {
  return {
    name: user?.name ?? '',
    currency: user?.currency ?? 'INR',
    alertDays: String(user?.alertDays ?? 7),
  };
}

export function validateProfileForm(values) {
  const errors = {};

  const name = String(values.name ?? '').trim();
  if (!name) errors.name = 'Name is required.';
  else if (name.length < 2) errors.name = 'Name must be at least 2 characters.';
  else if (name.length > 60) errors.name = 'Name must be at most 60 characters.';

  if (!CURRENCIES.includes(values.currency)) {
    errors.currency = 'Choose a display currency.';
  }

  const rawDays = String(values.alertDays ?? '').trim();
  if (!rawDays) {
    errors.alertDays = 'Alert window is required.';
  } else {
    const days = Number(rawDays);
    if (!Number.isInteger(days) || days < 1 || days > 60) {
      errors.alertDays = 'Alert window must be a whole number from 1 to 60 days.';
    }
  }

  return errors;
}

export function buildProfilePayload(values, user) {
  const payload = {};
  const name = String(values.name ?? '').trim();
  if (user && name !== user.name) payload.name = name;
  if (user && values.currency !== user.currency) payload.currency = values.currency;
  const alertDays = Number(String(values.alertDays ?? '').trim());
  if (user && alertDays !== user.alertDays) payload.alertDays = alertDays;
  return payload;
}
