import { describe, expect, test } from 'vitest';
import {
  POPULAR_SERVICE_KEYS,
  buildSampleReceipt,
  candidatePayloadFromForm,
  candidateToFormValues,
  confidenceLabel,
  findTrackedService,
  serviceMonogram,
  sourceLabel,
  validateReceiptFile,
  validateStatementFile,
} from '../utils/discovery';
describe('discovery helpers', () => {
  test('builds monograms and human labels', () => {
    expect(serviceMonogram('ChatGPT')).toBe('CH');
    expect(serviceMonogram('Amazon Web Services')).toBe('AW');
    expect(serviceMonogram('1Password')).toBe('1P');
    expect(confidenceLabel('high')).toBe('High confidence');
    expect(sourceLabel('gmail')).toBe('Gmail');
    expect(POPULAR_SERVICE_KEYS).toContain('openai');
    expect(POPULAR_SERVICE_KEYS).toContain('anthropic');
  });

  test('validates receipt and statement files', () => {
    expect(validateReceiptFile({ name: 'receipt.eml', size: 1200 })).toBe('');
    expect(validateReceiptFile({ name: 'receipt.txt', size: 1200 })).toBe('');
    expect(validateReceiptFile({ name: 'receipt.pdf', size: 1200 })).toMatch(/\.eml or \.txt/);
    expect(validateReceiptFile({ name: 'receipt.eml', size: 2 * 1024 * 1024 })).toMatch(/1 MB/);
    expect(validateStatementFile({ name: 'statement.csv', size: 1000 })).toBe('');
    expect(validateStatementFile({ name: 'statement.xlsx', size: 1000 })).toMatch(/\.csv/);
    expect(validateStatementFile({ name: 'statement.csv', size: 0 })).toMatch(/empty/);
  });

  test('sample receipts are labelled and extractable by the shared parser shape', () => {
    const chatgpt = buildSampleReceipt(
      { key: 'openai', name: 'ChatGPT', vendor: 'OpenAI', category: 'Other' },
      { currency: 'INR', now: new Date('2026-12-19T10:00:00Z') },
    );
    expect(chatgpt).toContain('Sample receipt for ChatGPT');
    expect(chatgpt).toContain('Subject: Your ChatGPT receipt');
    expect(chatgpt).toContain('Amount charged: ₹499.00');
    expect(chatgpt).toContain('Next billing date: 2 Jan 2027');

    const figma = buildSampleReceipt(
      { key: 'figma', name: 'Figma', vendor: 'Figma', category: 'Design' },
      { currency: 'USD', now: new Date('2026-12-19T10:00:00Z') },
    );
    expect(figma).toContain('From: Figma <billing@figma.example>');
    expect(figma).toContain('Amount charged: $15.00');
    expect(figma).toContain('Billing cycle: Monthly');
    expect(figma).toContain('Next billing date: 2 Jan 2027');
  });

  test('maps candidates to editable form values and payloads', () => {
    const values = candidateToFormValues({
      name: 'ChatGPT Plus',
      vendor: 'OpenAI',
      category: 'Other',
      cost: 20,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-12',
      seats: 1,
      autoRenew: true,
      status: 'active',
    });
    expect(values).toMatchObject({
      name: 'ChatGPT Plus',
      vendor: 'OpenAI',
      cost: '20',
      nextRenewalDate: '2027-01-12',
      seats: '1',
    });
    const payload = candidatePayloadFromForm(values, 'Added from a receipt');
    expect(payload).toEqual({
      name: 'ChatGPT Plus',
      vendor: 'OpenAI',
      category: 'Other',
      cost: 20,
      billingCycle: 'monthly',
      nextRenewalDate: '2027-01-12',
      seats: 1,
      status: 'active',
      autoRenew: true,
      owner: null,
      notes: 'Added from a receipt',
    });

    const minimal = candidatePayloadFromForm(
      candidateToFormValues({
        name: 'Figma',
        vendor: 'Figma',
        category: 'Design',
        cost: 15,
        billingCycle: 'monthly',
        nextRenewalDate: '2027-01-09',
      }),
      'Added from a receipt',
    );
    expect(minimal).toMatchObject({
      seats: 1,
      status: 'active',
      autoRenew: true,
      owner: null,
      notes: 'Added from a receipt',
    });
  });

  test('finds already tracked services across naming variations', () => {
    const subscriptions = [
      { id: '1', name: 'ChatGPT Plus' },
      { id: '2', name: 'Figma Professional' },
      { id: '3', name: 'Netflix' },
    ];
    expect(findTrackedService(subscriptions, { name: 'ChatGPT', vendor: 'OpenAI' })).toEqual(
      subscriptions[0],
    );
    expect(findTrackedService(subscriptions, { name: 'Figma', vendor: 'Figma' })).toEqual(
      subscriptions[1],
    );
    expect(findTrackedService(subscriptions, { name: 'Slack', vendor: 'Slack' })).toBeNull();
  });
});
