import { useState } from 'react';
import { createSubscription, updateSubscription } from '../api/subscriptions.api';
import {
  BILLING_CYCLES,
  CATEGORIES,
  CURRENCY_SYMBOLS,
  SUBSCRIPTION_STATUSES,
} from '../utils/constants';
import { fieldErrors, getApiError } from '../utils/errors';
import {
  buildSubscriptionPayload,
  subscriptionToFormValues,
  validateSubscriptionForm,
} from '../utils/subscription';
import Icon from './Icon';
import Modal from './Modal';
import Spinner from './Spinner';

const KNOWN_FIELDS = [
  'name',
  'vendor',
  'category',
  'cost',
  'billingCycle',
  'nextRenewalDate',
  'seats',
  'status',
  'autoRenew',
  'owner',
  'notes',
];

const CYCLE_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

const STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'cancelled', label: 'Cancelled' },
];

function defaultRenewalDate() {
  const now = new Date();
  const future = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 30),
  );
  return `${future.getUTCFullYear()}-${String(future.getUTCMonth() + 1).padStart(2, '0')}-${String(
    future.getUTCDate(),
  ).padStart(2, '0')}`;
}

function initialValues(subscription, preset) {
  const base = subscriptionToFormValues(subscription);
  if (subscription || !preset) return base;
  return {
    ...base,
    name: preset.name || base.name,
    vendor: preset.vendor || base.vendor,
    category: preset.category || base.category,
    nextRenewalDate: base.nextRenewalDate || defaultRenewalDate(),
  };
}

export default function SubscriptionForm({
  subscription,
  preset = null,
  currency = 'INR',
  onClose,
  onSaved,
}) {
  const isEdit = Boolean(subscription);
  const [values, setValues] = useState(() => initialValues(subscription, preset));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);

  function setField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (formError) setFormError('');
  }

  function ariaProps(field) {
    return {
      'aria-invalid': errors[field] ? 'true' : undefined,
      'aria-describedby': errors[field] ? `subscription-${field}-error` : undefined,
    };
  }

  function renderError(field) {
    if (!errors[field]) return null;
    return (
      <p id={`subscription-${field}-error`} className="form-error" role="alert">
        {errors[field]}
      </p>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validateSubscriptionForm(values);
    setErrors(clientErrors);
    setFormError('');
    if (Object.keys(clientErrors).length > 0) return;

    setPending(true);
    try {
      const payload = buildSubscriptionPayload(values);
      const saved = isEdit
        ? await updateSubscription(subscription.id, payload)
        : await createSubscription(payload);
      onSaved(saved, isEdit ? 'edit' : 'create');
    } catch (error) {
      const apiError = getApiError(error);
      const fields = fieldErrors(apiError.details);
      const mapped = {};
      let hasUnmatched = false;
      for (const [key, message] of Object.entries(fields)) {
        if (KNOWN_FIELDS.includes(key)) mapped[key] = message;
        else hasUnmatched = true;
      }
      if (Object.keys(mapped).length > 0) setErrors(mapped);
      if (Object.keys(mapped).length === 0 || hasUnmatched) setFormError(apiError.message);
    } finally {
      setPending(false);
    }
  }

  const currencySymbol = CURRENCY_SYMBOLS[currency] || '₹';

  return (
    <Modal
      title={isEdit ? 'Edit subscription' : 'Add subscription'}
      onClose={onClose}
      pending={pending}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" form="subscription-form" className="btn btn--primary" disabled={pending}>
            {pending ? (
              <Spinner size={16} />
            ) : (
              <Icon name={isEdit ? 'check' : 'plus'} size={17} />
            )}
            {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Add subscription'}
          </button>
        </>
      }
    >
      <form id="subscription-form" className="form-grid" onSubmit={handleSubmit} noValidate>
        {preset && !isEdit ? (
          <p className="form-prefill-note field--full">
            <Icon name="sparkles" size={15} />
            Prefilled from the connector catalog. Add the amount and confirm the renewal date.
          </p>
        ) : null}
        {formError ? (
          <div className="form-alert field--full" role="alert">
            <Icon name="alert" size={18} />
            <span>{formError}</span>
          </div>
        ) : null}

        <div className="field field--full">
          <label className="label" htmlFor="subscription-name">
            Name <span className="label__required" aria-hidden="true">*</span>
          </label>
          <input
            id="subscription-name"
            name="name"
            type="text"
            className="input"
            placeholder="e.g. ChatGPT Plus"
            value={values.name}
            onChange={(event) => setField('name', event.target.value)}
            required
            aria-required="true"
            disabled={pending}
            data-autofocus
            {...ariaProps('name')}
          />
          {renderError('name')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-vendor">
            Vendor <span className="label__optional">Optional</span>
          </label>
          <input
            id="subscription-vendor"
            name="vendor"
            type="text"
            className="input"
            placeholder="e.g. OpenAI"
            value={values.vendor}
            onChange={(event) => setField('vendor', event.target.value)}
            disabled={pending}
            {...ariaProps('vendor')}
          />
          {renderError('vendor')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-category">
            Category <span className="label__required" aria-hidden="true">*</span>
          </label>
          <select
            id="subscription-category"
            name="category"
            className="select"
            value={values.category}
            onChange={(event) => setField('category', event.target.value)}
            required
            aria-required="true"
            disabled={pending}
            {...ariaProps('category')}
          >
            <option value="" disabled>
              Select a category
            </option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {renderError('category')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-cost">
            Cost per cycle <span className="label__required" aria-hidden="true">*</span>
          </label>
          <div className="input-affix">
            <span className="input-affix__prefix" aria-hidden="true">
              {currencySymbol}
            </span>
            <input
              id="subscription-cost"
              name="cost"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              max="1000000000"
              className="input"
              placeholder="0.00"
              value={values.cost}
              onChange={(event) => setField('cost', event.target.value)}
              required
              aria-required="true"
              disabled={pending}
              {...ariaProps('cost')}
            />
          </div>
          {renderError('cost')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-billingCycle">
            Billing cycle <span className="label__required" aria-hidden="true">*</span>
          </label>
          <select
            id="subscription-billingCycle"
            name="billingCycle"
            className="select"
            value={values.billingCycle}
            onChange={(event) => setField('billingCycle', event.target.value)}
            required
            aria-required="true"
            disabled={pending}
            {...ariaProps('billingCycle')}
          >
            {CYCLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {renderError('billingCycle')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-nextRenewalDate">
            Next renewal <span className="label__required" aria-hidden="true">*</span>
          </label>
          <input
            id="subscription-nextRenewalDate"
            name="nextRenewalDate"
            type="date"
            className="input"
            value={values.nextRenewalDate}
            onChange={(event) => setField('nextRenewalDate', event.target.value)}
            required
            aria-required="true"
            disabled={pending}
            {...ariaProps('nextRenewalDate')}
          />
          {renderError('nextRenewalDate')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-seats">
            Seats <span className="label__optional">Optional</span>
          </label>
          <input
            id="subscription-seats"
            name="seats"
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            max="10000"
            className="input"
            value={values.seats}
            onChange={(event) => setField('seats', event.target.value)}
            disabled={pending}
            {...ariaProps('seats')}
          />
          {renderError('seats')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-owner">
            Owner <span className="label__optional">Optional</span>
          </label>
          <input
            id="subscription-owner"
            name="owner"
            type="text"
            className="input"
            placeholder="e.g. Priya"
            value={values.owner}
            onChange={(event) => setField('owner', event.target.value)}
            disabled={pending}
            {...ariaProps('owner')}
          />
          {renderError('owner')}
        </div>

        <div className="field">
          <label className="label" htmlFor="subscription-status">
            Status
          </label>
          <select
            id="subscription-status"
            name="status"
            className="select"
            value={values.status}
            onChange={(event) => setField('status', event.target.value)}
            disabled={pending}
            {...ariaProps('status')}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {renderError('status')}
        </div>

        <div className="field field--full">
          <label className="checkbox" htmlFor="subscription-autoRenew">
            <input
              id="subscription-autoRenew"
              name="autoRenew"
              type="checkbox"
              checked={values.autoRenew}
              onChange={(event) => setField('autoRenew', event.target.checked)}
              disabled={pending}
            />
            <span>Auto-renews</span>
          </label>
          <p className="form-hint">
            When the renewal date passes, Duely rolls it forward by the billing cycle instead of
            cancelling.
          </p>
        </div>

        <div className="field field--full">
          <label className="label" htmlFor="subscription-notes">
            Notes <span className="label__optional">Optional</span>
          </label>
          <textarea
            id="subscription-notes"
            name="notes"
            className="textarea"
            placeholder="Plan details, renewal terms, anything worth remembering…"
            value={values.notes}
            onChange={(event) => setField('notes', event.target.value)}
            disabled={pending}
            {...ariaProps('notes')}
          />
          {renderError('notes')}
        </div>
      </form>
    </Modal>
  );
}
