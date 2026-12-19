import { CURRENCY_SYMBOLS } from './constants';
import { buildSubscriptionPayload, subscriptionToFormValues } from './subscription';

export const MAX_RECEIPT_BYTES = 1024 * 1024;
export const MAX_STATEMENT_BYTES = 1024 * 1024;

export const POPULAR_SERVICE_KEYS = Object.freeze([
  'openai',
  'anthropic',
  'google-workspace',
  'microsoft-365',
  'github',
  'figma',
  'slack',
  'notion',
  'aws',
  'vercel',
  'adobe',
  'canva',
  'cursor',
  'perplexity',
  'hubspot',
  'zoom',
  'mixpanel',
  '1password',
  'netflix',
  'spotify',
]);

const CONFIDENCE_LABELS = Object.freeze({
  high: 'High confidence',
  medium: 'Likely match',
  low: 'Needs a check',
});

const SOURCE_LABELS = Object.freeze({
  gmail: 'Gmail',
  receipt: 'Receipt',
  statement: 'Bank statement',
});

const SAMPLE_COSTS = {
  INR: {
    Cloud: 2000,
    'Dev Tools': 1200,
    Design: 1500,
    Communication: 800,
    Marketing: 1800,
    Analytics: 900,
    Security: 400,
    Other: 499,
  },
  USD: {
    Cloud: 29,
    'Dev Tools': 12,
    Design: 15,
    Communication: 8,
    Marketing: 24,
    Analytics: 12,
    Security: 5,
    Other: 9,
  },
  EUR: {
    Cloud: 25,
    'Dev Tools': 10,
    Design: 13,
    Communication: 7,
    Marketing: 21,
    Analytics: 10,
    Security: 4,
    Other: 8,
  },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function confidenceLabel(confidence) {
  return CONFIDENCE_LABELS[confidence] || CONFIDENCE_LABELS.medium;
}

export function sourceLabel(source) {
  return SOURCE_LABELS[source] || 'Discovery';
}

/** Two-letter monogram for a service tile ("ChatGPT" -> "CH", "AWS" stays short). */
export function serviceMonogram(name) {
  const words = String(name || '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function validateReceiptFile(file) {
  if (!file) return 'Choose a receipt file to scan.';
  const name = typeof file.name === 'string' ? file.name.toLowerCase() : '';
  if (!name.endsWith('.eml') && !name.endsWith('.txt')) {
    return 'Upload an .eml or .txt receipt file.';
  }
  if (typeof file.size === 'number' && file.size > MAX_RECEIPT_BYTES) {
    return 'Receipt files must be 1 MB or smaller.';
  }
  if (typeof file.size === 'number' && file.size === 0) {
    return 'The selected file is empty.';
  }
  return '';
}

export function validateStatementFile(file) {
  if (!file) return 'Choose a statement CSV to scan.';
  const name = typeof file.name === 'string' ? file.name.toLowerCase() : '';
  if (!name.endsWith('.csv')) return 'Only .csv statement files are accepted.';
  if (typeof file.size === 'number' && file.size > MAX_STATEMENT_BYTES) {
    return 'Statement files must be 1 MB or smaller.';
  }
  if (typeof file.size === 'number' && file.size === 0) {
    return 'The selected file is empty.';
  }
  return '';
}

function formatSampleDate(date) {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function formatSampleCost(amount, currency) {
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN').format(amount);
  }
  return new Intl.NumberFormat('en-US').format(amount);
}

/**
 * Sample receipts are clearly labelled and parsed exactly like real receipts.
 */
export function buildSampleReceipt(service, { currency = 'INR', now = new Date() } = {}) {
  const code = Object.prototype.hasOwnProperty.call(SAMPLE_COSTS, currency) ? currency : 'INR';
  const symbol = CURRENCY_SYMBOLS[code] || '₹';
  const costs = SAMPLE_COSTS[code];
  const amount = costs[service.category] ?? costs.Other;
  const renewal = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 14),
  );
  const vendor = service.vendor || service.name;
  const slug = String(vendor).toLowerCase().replace(/[^a-z0-9]+/g, '') || 'service';
  return [
    `From: ${vendor} <billing@${slug}.example>`,
    `Subject: Your ${service.name} receipt`,
    `Sample receipt for ${service.name}`,
    `Plan: ${service.name}`,
    `Amount charged: ${symbol}${formatSampleCost(amount, code)}.00`,
    'Billing cycle: Monthly',
    `Next billing date: ${formatSampleDate(renewal)}`,
  ].join('\n');
}

/** Finds the tracked subscription that matches a catalog service, if any. */
export function findTrackedService(subscriptions, service) {
  if (!Array.isArray(subscriptions) || !service) return null;
  const targets = [service.name, service.vendor]
    .map((value) => String(value || '').trim().toLowerCase())
    .filter((value) => value.length >= 4);
  if (targets.length === 0) return null;
  return (
    subscriptions.find((subscription) => {
      const name = String(subscription.name || '').trim().toLowerCase();
      if (name.length < 4) return false;
      return targets.some((target) => {
        if (name === target) return true;
        const shorter = Math.min(name.length, target.length);
        if (shorter < 4) return false;
        return name.startsWith(target) || target.startsWith(name);
      });
    }) || null
  );
}

/** Converts a discovered candidate into editable form values for review. */
export function candidateToFormValues(candidate) {
  return subscriptionToFormValues({
    name: candidate.name,
    vendor: candidate.vendor,
    category: candidate.category,
    cost: candidate.cost,
    billingCycle: candidate.billingCycle,
    nextRenewalDate: candidate.nextRenewalDate,
    seats: candidate.seats ?? 1,
    status: candidate.status || 'active',
    autoRenew: candidate.autoRenew !== false,
    owner: candidate.owner ?? '',
    notes: candidate.notes ?? '',
  });
}

/** Builds a create-subscription payload from reviewed form values. */
export function candidatePayloadFromForm(values, extraNotes) {
  const payload = buildSubscriptionPayload(values);
  if (!payload.notes && extraNotes) payload.notes = extraNotes;
  return payload;
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return Number(count) === 1 ? singular : plural;
}
