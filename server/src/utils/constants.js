const CATEGORIES = Object.freeze([
  'Cloud',
  'Dev Tools',
  'Design',
  'Communication',
  'Marketing',
  'Analytics',
  'Security',
  'Other',
]);

const BILLING_CYCLES = Object.freeze(['monthly', 'quarterly', 'yearly']);

const SUBSCRIPTION_STATUSES = Object.freeze(['active', 'paused', 'cancelled']);

const CURRENCIES = Object.freeze(['INR', 'USD', 'EUR']);

const CYCLE_LABELS = Object.freeze({
  monthly: 'month',
  quarterly: 'quarter',
  yearly: 'year',
});

const MAX_COST = 1_000_000_000;
const MAX_CSV_BYTES = 1024 * 1024;
const MAX_CSV_ROWS = 500;
const CSV_COLUMNS = Object.freeze([
  'name',
  'vendor',
  'category',
  'cost',
  'billingCycle',
  'nextRenewalDate',
  'seats',
  'autoRenew',
  'status',
  'owner',
  'notes',
]);

module.exports = {
  CATEGORIES,
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
  CURRENCIES,
  CYCLE_LABELS,
  MAX_COST,
  MAX_CSV_BYTES,
  MAX_CSV_ROWS,
  CSV_COLUMNS,
};
