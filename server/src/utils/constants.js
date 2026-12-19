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

module.exports = {
  CATEGORIES,
  BILLING_CYCLES,
  SUBSCRIPTION_STATUSES,
  CURRENCIES,
  CYCLE_LABELS,
  MAX_COST,
};
