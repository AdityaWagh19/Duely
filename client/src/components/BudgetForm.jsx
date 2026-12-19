import { useState } from 'react';
import { upsertBudget } from '../api/budgets.api';
import { CATEGORIES, CURRENCY_SYMBOLS } from '../utils/constants';
import { fieldErrors, getApiError } from '../utils/errors';
import Icon from './Icon';
import Modal from './Modal';
import Spinner from './Spinner';

function validate(category, monthlyLimit) {
  const errors = {};
  if (!CATEGORIES.includes(category)) errors.category = 'Choose a category.';
  const raw = String(monthlyLimit ?? '').trim();
  if (!raw) {
    errors.monthlyLimit = 'Monthly limit is required.';
  } else {
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) {
      errors.monthlyLimit = 'Enter a monthly limit greater than 0.';
    } else if (value > 1_000_000_000) {
      errors.monthlyLimit = 'Monthly limit must be at most 1,000,000,000.';
    }
  }
  return errors;
}

export default function BudgetForm({
  mode = 'create',
  initialCategory = 'Cloud',
  initialLimit = '',
  budgets = [],
  currency = 'INR',
  onClose,
  onSaved,
}) {
  const isEdit = mode === 'edit';
  const [category, setCategory] = useState(initialCategory);
  const [monthlyLimit, setMonthlyLimit] = useState(String(initialLimit ?? ''));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);

  function clearError(field) {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (formError) setFormError('');
  }

  function handleCategoryChange(value) {
    setCategory(value);
    clearError('category');
    if (!isEdit) {
      const existing = budgets.find((budget) => budget.category === value);
      setMonthlyLimit(existing ? String(existing.monthlyLimit) : '');
      clearError('monthlyLimit');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validate(category, monthlyLimit);
    setErrors(clientErrors);
    setFormError('');
    if (Object.keys(clientErrors).length > 0) return;

    setPending(true);
    try {
      const saved = await upsertBudget(category, Number(String(monthlyLimit).trim()));
      onSaved(saved, isEdit ? 'edit' : 'create');
    } catch (error) {
      const apiError = getApiError(error);
      const fields = fieldErrors(apiError.details);
      const mapped = {};
      if (fields.monthlyLimit) mapped.monthlyLimit = fields.monthlyLimit;
      if (fields.category) mapped.category = fields.category;
      if (Object.keys(mapped).length > 0) setErrors(mapped);
      if (Object.keys(mapped).length === 0 || fields.id || fields.body || fields.params) {
        setFormError(apiError.message);
      }
    } finally {
      setPending(false);
    }
  }

  const symbol = CURRENCY_SYMBOLS[currency] || '₹';
  const existingForCategory = budgets.find((budget) => budget.category === category);

  return (
    <Modal
      title={isEdit ? 'Edit budget' : 'Set budget'}
      onClose={onClose}
      pending={pending}
      footer={
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" form="budget-form" className="btn btn--primary" disabled={pending}>
            {pending ? <Spinner size={16} /> : <Icon name="check" size={17} />}
            {pending ? 'Saving…' : isEdit ? 'Save changes' : 'Save budget'}
          </button>
        </>
      }
    >
      <form id="budget-form" className="stack" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="form-alert" role="alert">
            <Icon name="alert" size={18} />
            <span>{formError}</span>
          </div>
        ) : null}

        <div className="field">
          <label className="label" htmlFor="budget-category">
            Category <span className="label__required" aria-hidden="true">*</span>
          </label>
          <select
            id="budget-category"
            name="category"
            className="select"
            value={category}
            onChange={(event) => handleCategoryChange(event.target.value)}
            disabled={isEdit || pending}
            aria-invalid={errors.category ? 'true' : undefined}
            aria-describedby={errors.category ? 'budget-category-error' : undefined}
          >
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          {!isEdit && existingForCategory ? (
            <p className="form-hint">
              This category already has a budget — saving will update its limit.
            </p>
          ) : null}
          {errors.category ? (
            <p id="budget-category-error" className="form-error" role="alert">
              {errors.category}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="budget-monthlyLimit">
            Monthly limit <span className="label__required" aria-hidden="true">*</span>
          </label>
          <div className="input-affix">
            <span className="input-affix__prefix" aria-hidden="true">
              {symbol}
            </span>
            <input
              id="budget-monthlyLimit"
              name="monthlyLimit"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              max="1000000000"
              className="input"
              placeholder="0.00"
              value={monthlyLimit}
              onChange={(event) => {
                setMonthlyLimit(event.target.value);
                clearError('monthlyLimit');
              }}
              required
              aria-required="true"
              aria-invalid={errors.monthlyLimit ? 'true' : undefined}
              aria-describedby={
                errors.monthlyLimit ? 'budget-monthlyLimit-error' : 'budget-monthlyLimit-hint'
              }
              disabled={pending}
              data-autofocus
            />
          </div>
          {errors.monthlyLimit ? (
            <p id="budget-monthlyLimit-error" className="form-error" role="alert">
              {errors.monthlyLimit}
            </p>
          ) : (
            <p id="budget-monthlyLimit-hint" className="form-hint">
              Compared with active monthly spend in {category}. Status updates automatically.
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
