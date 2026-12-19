import {
  BILLING_CYCLES,
  CATEGORIES,
  SUBSCRIPTION_STATUSES,
} from './constants';
import { isValidDateOnly } from './format';

export function subscriptionToFormValues(subscription) {
  if (!subscription) {
    return {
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
    };
  }
  return {
    name: subscription.name ?? '',
    vendor: subscription.vendor ?? '',
    category: subscription.category ?? '',
    cost:
      subscription.cost !== undefined && subscription.cost !== null
        ? String(subscription.cost)
        : '',
    billingCycle: subscription.billingCycle ?? 'monthly',
    nextRenewalDate: subscription.nextRenewalDate ?? '',
    seats:
      subscription.seats !== undefined && subscription.seats !== null
        ? String(subscription.seats)
        : '1',
    status: subscription.status ?? 'active',
    autoRenew: Boolean(subscription.autoRenew),
    owner: subscription.owner ?? '',
    notes: subscription.notes ?? '',
  };
}

export function validateSubscriptionForm(values) {
  const errors = {};

  const name = String(values.name ?? '').trim();
  if (!name) errors.name = 'Name is required.';
  else if (name.length > 80) errors.name = 'Name must be at most 80 characters.';

  const vendor = String(values.vendor ?? '').trim();
  if (vendor.length > 80) errors.vendor = 'Vendor must be at most 80 characters.';

  if (!CATEGORIES.includes(values.category)) errors.category = 'Choose a category.';

  const costRaw = String(values.cost ?? '').trim();
  if (!costRaw) errors.cost = 'Cost is required.';
  else {
    const cost = Number(costRaw);
    if (!Number.isFinite(cost)) errors.cost = 'Enter a valid amount.';
    else if (cost < 0) errors.cost = 'Cost cannot be negative.';
    else if (cost > 1_000_000_000) errors.cost = 'Cost must be at most 1,000,000,000.';
  }

  if (!BILLING_CYCLES.includes(values.billingCycle)) {
    errors.billingCycle = 'Choose a billing cycle.';
  }

  const dateRaw = String(values.nextRenewalDate ?? '').trim();
  if (!dateRaw) errors.nextRenewalDate = 'Next renewal date is required.';
  else if (!isValidDateOnly(dateRaw)) {
    errors.nextRenewalDate = 'Use a valid date in YYYY-MM-DD format.';
  }

  const seatsRaw = String(values.seats ?? '').trim();
  if (seatsRaw !== '') {
    const seats = Number(seatsRaw);
    if (!Number.isInteger(seats) || seats < 1 || seats > 10000) {
      errors.seats = 'Seats must be a whole number from 1 to 10,000.';
    }
  }

  if (!SUBSCRIPTION_STATUSES.includes(values.status)) errors.status = 'Choose a status.';

  const owner = String(values.owner ?? '').trim();
  if (owner.length > 80) errors.owner = 'Owner must be at most 80 characters.';

  const notes = String(values.notes ?? '').trim();
  if (notes.length > 500) errors.notes = 'Notes must be at most 500 characters.';

  return errors;
}

export function buildSubscriptionPayload(values) {
  const seatsRaw = String(values.seats ?? '').trim();
  return {
    name: String(values.name ?? '').trim(),
    vendor: String(values.vendor ?? '').trim() || null,
    category: values.category,
    cost: Number(String(values.cost ?? '').trim()),
    billingCycle: values.billingCycle,
    nextRenewalDate: String(values.nextRenewalDate ?? '').trim(),
    seats: seatsRaw === '' ? 1 : Number(seatsRaw),
    status: values.status,
    autoRenew: Boolean(values.autoRenew),
    owner: String(values.owner ?? '').trim() || null,
    notes: String(values.notes ?? '').trim() || null,
  };
}
