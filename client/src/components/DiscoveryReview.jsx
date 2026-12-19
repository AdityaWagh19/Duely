import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createSubscription } from '../api/subscriptions.api';
import { useToast } from '../context/ToastContext';
import {
  CATEGORIES,
  CATEGORY_COLOR_VAR,
  CURRENCY_SYMBOLS,
} from '../utils/constants';
import {
  candidatePayloadFromForm,
  candidateToFormValues,
  confidenceLabel,
  pluralize,
  sourceLabel,
} from '../utils/discovery';
import { fieldErrors, getApiError } from '../utils/errors';
import { validateSubscriptionForm } from '../utils/subscription';
import Icon from './Icon';
import ServiceLogo from './ServiceLogo';
import Spinner from './Spinner';

const CYCLE_OPTIONS = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];

const EMPTY_COPY = {
  receipt: {
    title: 'No subscription details found',
    description:
      'That email did not include a plan, amount and billing cycle we could read. Try another email or add the subscription manually.',
  },
  statement: {
    title: 'No repeating charges found',
    description:
      'Nothing matched a monthly, quarterly or yearly pattern. Check that the CSV has date, description and amount (or debit) columns.',
  },
  gmail: {
    title: 'No matching receipts in Gmail',
    description:
      'Try scanning another service or upload a receipt from your inbox to add it right away.',
  },
};

function buildItems(result) {
  return (result.candidates || []).map((candidate, index) => ({
    id: `${index}-${candidate.name}-${candidate.cost}`,
    candidate,
    values: candidateToFormValues(candidate),
    included: !candidate.duplicateOf,
    errors: {},
    addError: '',
  }));
}

export default function DiscoveryReview({ result, currency = 'INR', onDismiss, onAdded }) {
  const toast = useToast();
  const [items, setItems] = useState(() => buildItems(result));
  const [submitting, setSubmitting] = useState(false);
  const [addedCount, setAddedCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [validationNotice, setValidationNotice] = useState('');

  useEffect(() => {
    setItems(buildItems(result));
    setAddedCount(0);
    setFinished(false);
    setValidationNotice('');
  }, [result]);

  const source = result.source || 'receipt';
  const totalFound = (result.candidates || []).length;
  const selectedCount = items.filter((item) => item.included).length;
  const symbol = CURRENCY_SYMBOLS[currency] || '₹';

  if (totalFound === 0) {
    const copy = EMPTY_COPY[source] || EMPTY_COPY.receipt;
    return (
      <section className="card review-card" aria-labelledby="review-empty-title">
        <div className="review-empty">
          <span className="review-empty__icon" aria-hidden="true">
            <Icon name="search" size={22} />
          </span>
          <div>
            <h2 id="review-empty-title" className="review-empty__title">
              {copy.title}
            </h2>
            <p className="review-empty__copy">{copy.description}</p>
          </div>
          <div className="review-empty__actions">
            <Link to="/subscriptions?new=1" className="btn btn--ghost btn--sm">
              <Icon name="plus" size={15} />
              Add manually
            </Link>
            <button type="button" className="btn btn--text btn--brand" onClick={onDismiss}>
              Dismiss
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (finished) {
    return (
      <section className="card review-card" aria-labelledby="review-done-title">
        <div className="review-done" role="status">
          <span className="review-done__icon" aria-hidden="true">
            <Icon name="check" size={24} />
          </span>
          <h2 id="review-done-title" className="review-done__title">
            All set. {addedCount} {pluralize(addedCount, 'subscription')} added.
          </h2>
          <p className="review-done__copy">
            Your dashboard, budgets and renewal alerts are already up to date.
          </p>
          <div className="review-done__actions">
            <Link to="/subscriptions" className="btn btn--primary">
              View subscriptions
              <Icon name="arrow-right" size={16} />
            </Link>
            <button type="button" className="btn btn--ghost" onClick={onDismiss}>
              Done
            </button>
          </div>
        </div>
      </section>
    );
  }

  function updateField(id, field, value) {
    setValidationNotice('');
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              values: { ...item.values, [field]: value },
              errors: { ...item.errors, [field]: undefined },
              addError: '',
            }
          : item,
      ),
    );
  }

  function toggleItem(id) {
    if (submitting) return;
    setValidationNotice('');
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, included: !item.included } : item)),
    );
  }

  function setAllIncluded(included) {
    if (submitting) return;
    setValidationNotice('');
    setItems((current) => current.map((item) => ({ ...item, included })));
  }

  async function submitTargets(targets) {
    if (submitting || targets.length === 0) return;

    setSubmitting(true);
    setValidationNotice('');
    const validated = targets.map((item) => ({
      item,
      errors: validateSubscriptionForm(item.values),
    }));
    const invalid = new Map();
    for (const entry of validated) {
      if (Object.keys(entry.errors).length > 0) invalid.set(entry.item.id, entry.errors);
    }
    if (invalid.size > 0) {
      setItems((current) =>
        current.map((item) =>
          invalid.has(item.id) ? { ...item, errors: invalid.get(item.id) } : item,
        ),
      );
      setValidationNotice(
        `Fix the highlighted ${pluralize(invalid.size, 'row')} before adding.`,
      );
    }

    const ready = validated.filter((entry) => Object.keys(entry.errors).length === 0);
    const succeeded = new Set();
    const failed = new Map();
    let added = 0;

    for (const { item } of ready) {
      try {
        const payload = candidatePayloadFromForm(
          item.values,
          `Added from ${sourceLabel(item.candidate.source || source).toLowerCase()}`,
        );
        await createSubscription(payload);
        succeeded.add(item.id);
        added += 1;
      } catch (error) {
        const apiError = getApiError(error);
        failed.set(item.id, {
          errors: fieldErrors(apiError.details),
          message: apiError.message,
        });
      }
    }

    const remaining = items.filter((item) => !succeeded.has(item.id));
    setItems(
      remaining.map((item) => {
        const failure = failed.get(item.id);
        return failure
          ? {
              ...item,
              errors: { ...item.errors, ...failure.errors },
              addError: failure.message,
            }
          : item;
      }),
    );
    if (added > 0) {
      setAddedCount((current) => current + added);
      toast.success(`Added ${added} ${pluralize(added, 'subscription')}.`);
      onAdded?.(added);
      if (remaining.length === 0) setFinished(true);
    }
    if (added === 0 && invalid.size === 0 && failed.size > 0) {
      toast.error('Could not add the selected subscriptions. Check the details and try again.');
    }
    setSubmitting(false);
  }

  function handleAddSelected() {
    return submitTargets(items.filter((item) => item.included));
  }

  function retryItem(id) {
    const target = items.find((item) => item.id === id);
    if (!target) return;
    return submitTargets([{ ...target, included: true }]);
  }

  return (
    <section className="card review-card" aria-labelledby="review-title" aria-live="polite">
      <header className="review-card__header">
        <div>
          <span className="connectors-kicker">{result.contextLabel || 'Discovery result'}</span>
          <h2 id="review-title" className="card__title">
            Review {items.length} {pluralize(items.length, 'match', 'matches')}
          </h2>
          <p className="card__subtitle">
            Check the details and untick anything you do not want. Nothing is saved until you add
            it.
          </p>
          {addedCount > 0 ? (
            <p className="review-added-note" role="status">
              Added {addedCount} {pluralize(addedCount, 'subscription')} so far. Add anything still
              selected below, or dismiss when you are done.
            </p>
          ) : null}
        </div>
        <div className="review-selection">
          <button
            type="button"
            className="btn btn--text btn--brand"
            onClick={() => setAllIncluded(true)}
            disabled={submitting || selectedCount === items.length}
          >
            Select all
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="btn btn--text btn--brand"
            onClick={() => setAllIncluded(false)}
            disabled={submitting || selectedCount === 0}
          >
            Clear selection
          </button>
        </div>
      </header>

      <div className="review-list">
        {items.map((item, index) => {
          const { candidate, values, errors } = item;
          const fieldId = (field) => `review-${index}-${field}`;
          const color = CATEGORY_COLOR_VAR[candidate.category] || 'var(--chart-8)';
          const mismatch =
            candidate.detectedCurrency &&
            candidate.detectedCurrency !== currency &&
            CURRENCY_SYMBOLS[candidate.detectedCurrency];
          return (
            <article
              key={item.id}
              className={`review-item${item.included ? '' : ' review-item--skipped'}${
                candidate.duplicateOf ? ' review-item--duplicate' : ''
              }`}
            >
              <div className="review-item__top">
                <label className="review-check">
                  <input
                    type="checkbox"
                    checked={item.included}
                    onChange={() => toggleItem(item.id)}
                    disabled={submitting}
                  />
                  <span className="review-check__box" aria-hidden="true">
                    <Icon name="check" size={12} />
                  </span>
                  <span className="sr-only">Include {candidate.name}</span>
                </label>
                <ServiceLogo
                  logoKey={candidate.serviceKey}
                  name={candidate.name}
                  vendor={candidate.vendor}
                  size={40}
                  tileColor={color}
                />
                <div className="review-item__title">
                  <div className="review-item__name">{candidate.name}</div>
                  <div className="review-item__evidence">
                    {candidate.evidence || 'Matched from a billing receipt'}
                  </div>
                </div>
                <div className="review-item__tags">
                  <span className={`review-confidence review-confidence--${candidate.confidence}`}>
                    {confidenceLabel(candidate.confidence)}
                  </span>
                  <span className="review-source">
                    {sourceLabel(candidate.source || source)}
                  </span>
                </div>
              </div>

              {candidate.duplicateOf ? (
                <p className="review-duplicate">
                  <Icon name="info" size={14} />
                  Already tracked as <strong>{candidate.duplicateOf}</strong>. Left unselected so
                  you do not count it twice.
                </p>
              ) : null}
              {mismatch ? (
                <p className="review-currency">
                  <Icon name="info" size={14} />
                  This receipt shows {candidate.detectedCurrency}. Duely stores amounts in your
                  display currency ({currency}) without converting, so adjust the number if needed.
                </p>
              ) : null}

              <div className="review-fields">
                <div className="field review-field review-field--wide">
                  <label className="label" htmlFor={fieldId('name')}>
                    Name
                  </label>
                  <input
                    id={fieldId('name')}
                    type="text"
                    className="input"
                    value={values.name}
                    onChange={(event) => updateField(item.id, 'name', event.target.value)}
                    disabled={submitting || !item.included}
                    aria-invalid={errors.name ? 'true' : undefined}
                  />
                  {errors.name ? <p className="form-error">{errors.name}</p> : null}
                </div>
                <div className="field review-field">
                  <label className="label" htmlFor={fieldId('category')}>
                    Category
                  </label>
                  <select
                    id={fieldId('category')}
                    className="select"
                    value={values.category}
                    onChange={(event) => updateField(item.id, 'category', event.target.value)}
                    disabled={submitting || !item.included}
                    aria-invalid={errors.category ? 'true' : undefined}
                  >
                    {CATEGORIES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                  {errors.category ? <p className="form-error">{errors.category}</p> : null}
                </div>
                <div className="field review-field">
                  <label className="label" htmlFor={fieldId('cost')}>
                    Amount
                  </label>
                  <div className="input-affix">
                    <span className="input-affix__prefix" aria-hidden="true">
                      {symbol}
                    </span>
                    <input
                      id={fieldId('cost')}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      className="input"
                      value={values.cost}
                      onChange={(event) => updateField(item.id, 'cost', event.target.value)}
                      disabled={submitting || !item.included}
                      aria-invalid={errors.cost ? 'true' : undefined}
                    />
                  </div>
                  {errors.cost ? <p className="form-error">{errors.cost}</p> : null}
                </div>
                <div className="field review-field">
                  <label className="label" htmlFor={fieldId('billingCycle')}>
                    Billing cycle
                  </label>
                  <select
                    id={fieldId('billingCycle')}
                    className="select"
                    value={values.billingCycle}
                    onChange={(event) =>
                      updateField(item.id, 'billingCycle', event.target.value)
                    }
                    disabled={submitting || !item.included}
                    aria-invalid={errors.billingCycle ? 'true' : undefined}
                  >
                    {CYCLE_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {errors.billingCycle ? (
                    <p className="form-error">{errors.billingCycle}</p>
                  ) : null}
                </div>
                <div className="field review-field">
                  <label className="label" htmlFor={fieldId('nextRenewalDate')}>
                    Next renewal
                  </label>
                  <input
                    id={fieldId('nextRenewalDate')}
                    type="date"
                    className="input"
                    value={values.nextRenewalDate}
                    onChange={(event) =>
                      updateField(item.id, 'nextRenewalDate', event.target.value)
                    }
                    disabled={submitting || !item.included}
                    aria-invalid={errors.nextRenewalDate ? 'true' : undefined}
                  />
                  {errors.nextRenewalDate ? (
                    <p className="form-error">{errors.nextRenewalDate}</p>
                  ) : null}
                </div>
              </div>

              {item.addError ? (
                <div className="form-alert review-item__error" role="alert">
                  <Icon name="alert" size={16} />
                  <span>{item.addError}</span>
                  {item.included ? (
                    <button
                      type="button"
                      className="btn btn--text btn--brand btn--sm"
                      onClick={() => retryItem(item.id)}
                      disabled={submitting}
                      aria-label={`Retry adding ${candidate.name}`}
                    >
                      Retry
                    </button>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      <footer className="review-actions">
        <span className="review-actions__count">
          {selectedCount} of {items.length} selected
        </span>
        {validationNotice ? (
          <p className="review-actions__notice" role="alert">
            {validationNotice}
          </p>
        ) : null}
        <div className="review-actions__buttons">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={onDismiss}
            disabled={submitting}
          >
            Dismiss
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleAddSelected}
            disabled={selectedCount === 0 || submitting}
          >
            {submitting ? <Spinner size={16} /> : <Icon name="plus" size={17} />}
            {submitting ? 'Adding…' : `Add selected (${selectedCount})`}
          </button>
        </div>
      </footer>
    </section>
  );
}
