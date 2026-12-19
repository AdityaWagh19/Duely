import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CURRENCIES, CURRENCY_SYMBOLS } from '../utils/constants';
import { fieldErrors, getApiError } from '../utils/errors';
import { initials } from '../utils/format';
import {
  buildProfilePayload,
  profileToFormValues,
  validateProfileForm,
} from '../utils/profile';

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const toast = useToast();

  const [values, setValues] = useState(() => profileToFormValues(user));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setValues(profileToFormValues(user));
  }, [user]);

  const changes = buildProfilePayload(values, user);
  const dirty = Object.keys(changes).length > 0;

  function setField(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (formError) setFormError('');
  }

  function ariaProps(field, hasHint = false) {
    let describedBy;
    if (errors[field]) describedBy = `settings-${field}-error`;
    else if (hasHint) describedBy = `settings-${field}-hint`;
    return {
      'aria-invalid': errors[field] ? 'true' : undefined,
      'aria-describedby': describedBy,
    };
  }

  function renderError(field) {
    if (!errors[field]) return null;
    return (
      <p id={`settings-${field}-error`} className="form-error" role="alert">
        {errors[field]}
      </p>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const clientErrors = validateProfileForm(values);
    setErrors(clientErrors);
    setFormError('');
    if (Object.keys(clientErrors).length > 0) return;
    if (!dirty) return;

    setPending(true);
    try {
      const updated = await updateUser(buildProfilePayload(values, user));
      setValues(profileToFormValues(updated));
      toast.success('Settings saved.');
    } catch (error) {
      const apiError = getApiError(error);
      const fields = fieldErrors(apiError.details);
      const mapped = {};
      for (const key of ['name', 'currency', 'alertDays']) {
        if (fields[key]) mapped[key] = fields[key];
      }
      if (Object.keys(mapped).length > 0) setErrors(mapped);
      else setFormError(apiError.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Name, display currency and how early renewal alerts arrive."
      />

      <div className="settings-layout">
        <div className="card settings-card">
          <div className="card__header">
            <div>
              <h2 className="card__title">Profile</h2>
              <p className="card__subtitle">
                How your account appears and how amounts and renewal alerts are displayed.
              </p>
            </div>
          </div>

          <form className="settings-form" onSubmit={handleSubmit} noValidate>
            {formError ? (
              <div className="form-alert" role="alert">
                <Icon name="alert" size={18} />
                <span>{formError}</span>
              </div>
            ) : null}

            <div className="form-grid">
              <div className="field">
                <label className="label" htmlFor="settings-email">
                  Email
                </label>
                <div className="input-icon-wrap">
                  <span className="input-icon-wrap__icon" aria-hidden="true">
                    <Icon name="mail" size={16} />
                  </span>
                  <input
                    id="settings-email"
                    type="email"
                    className="input"
                    value={user?.email || ''}
                    readOnly
                    aria-readonly="true"
                    aria-describedby="settings-email-hint"
                  />
                </div>
                <p id="settings-email-hint" className="form-hint">
                  Email is used to sign in and can&apos;t be changed here.
                </p>
              </div>

              <div className="field">
                <label className="label" htmlFor="settings-name">
                  Name <span className="label__required" aria-hidden="true">*</span>
                </label>
                <input
                  id="settings-name"
                  name="name"
                  type="text"
                  className="input"
                  autoComplete="name"
                  value={values.name}
                  onChange={(event) => setField('name', event.target.value)}
                  required
                  aria-required="true"
                  disabled={pending}
                  {...ariaProps('name')}
                />
                {renderError('name')}
              </div>

              <div className="field">
                <label className="label" htmlFor="settings-currency">
                  Display currency <span className="label__required" aria-hidden="true">*</span>
                </label>
                <select
                  id="settings-currency"
                  name="currency"
                  className="select"
                  value={values.currency}
                  onChange={(event) => setField('currency', event.target.value)}
                  required
                  aria-required="true"
                  disabled={pending}
                  {...ariaProps('currency', true)}
                >
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code} ({CURRENCY_SYMBOLS[code]})
                    </option>
                  ))}
                </select>
                {renderError('currency') || (
                  <p id="settings-currency-hint" className="form-hint">
                    Used for display only. Amounts are not converted.
                  </p>
                )}
              </div>

              <div className="field">
                <label className="label" htmlFor="settings-alertDays">
                  Renewal alert window <span className="label__required" aria-hidden="true">*</span>
                </label>
                <input
                  id="settings-alertDays"
                  name="alertDays"
                  type="number"
                  inputMode="numeric"
                  step="1"
                  min="1"
                  max="60"
                  className="input"
                  value={values.alertDays}
                  onChange={(event) => setField('alertDays', event.target.value)}
                  required
                  aria-required="true"
                  disabled={pending}
                  {...ariaProps('alertDays', true)}
                />
                {renderError('alertDays') || (
                  <p id="settings-alertDays-hint" className="form-hint">
                    Renewal alerts appear in the bell when a tool renews within this many days.
                  </p>
                )}
              </div>
            </div>

            <div className="form-actions">
              <button
                type="submit"
                className="btn btn--primary"
                disabled={!dirty || pending}
              >
                {pending ? <Spinner size={16} /> : <Icon name="check" size={17} />}
                {pending ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>

        <aside className="card settings-aside" aria-labelledby="settings-aside-title">
          <div className="settings-profile">
            <span className="avatar avatar--lg" aria-hidden="true">
              {initials(user?.name)}
            </span>
            <div>
              <b>{user?.name}</b>
              <span>{user?.email}</span>
            </div>
          </div>
          <div className="settings-aside__divider" />
          <h2 id="settings-aside-title" className="card__title">
            Good to know
          </h2>
          <ul className="connectors-points">
            <li>Duely shows one display currency at a time. Amounts are never converted automatically.</li>
            <li>Renewal alerts appear in the bell for active subscriptions due within your window.</li>
            <li>Changing these preferences never changes your subscriptions or budgets.</li>
          </ul>
        </aside>
      </div>
    </>
  );
}
