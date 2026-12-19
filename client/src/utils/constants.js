export const CATEGORIES = Object.freeze([
  'Cloud',
  'Dev Tools',
  'Design',
  'Communication',
  'Marketing',
  'Analytics',
  'Security',
  'Other',
]);

export const BILLING_CYCLES = Object.freeze(['monthly', 'quarterly', 'yearly']);

export const SUBSCRIPTION_STATUSES = Object.freeze(['active', 'paused', 'cancelled']);

export const CURRENCIES = Object.freeze(['INR', 'USD', 'EUR']);

export const CURRENCY_SYMBOLS = Object.freeze({
  INR: '₹',
  USD: '$',
  EUR: '€',
});

export const CYCLE_LABELS = Object.freeze({
  monthly: 'month',
  quarterly: 'quarter',
  yearly: 'year',
});

export const CATEGORY_COLOR_VAR = Object.freeze({
  Cloud: 'var(--chart-1)',
  'Dev Tools': 'var(--chart-2)',
  Design: 'var(--chart-3)',
  Communication: 'var(--chart-4)',
  Marketing: 'var(--chart-5)',
  Analytics: 'var(--chart-6)',
  Security: 'var(--chart-7)',
  Other: 'var(--chart-8)',
});

export const SUBSCRIPTION_STATUS_META = Object.freeze({
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
});

export const BUDGET_STATUS_META = Object.freeze({
  ok: { label: 'On track', tone: 'success' },
  warning: { label: 'Near limit', tone: 'warning' },
  exceeded: { label: 'Over budget', tone: 'danger' },
});

export const SORT_OPTIONS = Object.freeze([
  { value: 'nextRenewalDate', label: 'Renewal date (soonest)' },
  { value: '-nextRenewalDate', label: 'Renewal date (latest)' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: '-name', label: 'Name (Z–A)' },
  { value: '-cost', label: 'Cost (high to low)' },
  { value: 'cost', label: 'Cost (low to high)' },
  { value: '-createdAt', label: 'Newest first' },
  { value: 'createdAt', label: 'Oldest first' },
]);

export const DEFAULT_PAGE_SIZE = 10;
