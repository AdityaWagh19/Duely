import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fieldErrors, getApiError } from '../utils/errors';
import Icon from '../components/Icon';
import Spinner from '../components/Spinner';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(values) {
  const errors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Name is required.';
  else if (name.length < 2) errors.name = 'Name must be at least 2 characters.';
  else if (name.length > 60) errors.name = 'Name must be at most 60 characters.';

  if (!values.email.trim()) errors.email = 'Email is required.';
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Enter a valid email address.';

  if (!values.password) errors.password = 'Password is required.';
  else if (values.password.length < 8) errors.password = 'Password must be at least 8 characters.';
  else if (values.password.length > 72) errors.password = 'Password must be at most 72 characters.';
  return errors;
}

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);

  function clearFieldError(field) {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (formError) setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const values = { name: name.trim(), email: email.trim(), password };
    const clientErrors = validate(values);
    setErrors(clientErrors);
    setFormError('');
    if (Object.keys(clientErrors).length > 0) return;

    setPending(true);
    try {
      await register(values);
      toast.success('Account created. Welcome to Duely.');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const apiError = getApiError(error);
      const fields = fieldErrors(apiError.details);
      const mapped = {};
      for (const key of ['name', 'email', 'password']) {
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
      <div className="auth-form__heading">
        <h1 className="auth-form__title">Create your account</h1>
        <p className="auth-form__subtitle">
          Start tracking every subscription in minutes — no card required.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {formError ? (
          <div className="form-alert" role="alert">
            <Icon name="alert" size={18} />
            <span>{formError}</span>
          </div>
        ) : null}

        <div className="field">
          <label className="label" htmlFor="register-name">
            Name
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            className="input"
            autoComplete="name"
            placeholder="Priya Sharma"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearFieldError('name');
            }}
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'register-name-error' : undefined}
            required
            disabled={pending}
          />
          {errors.name ? (
            <p id="register-name-error" className="form-error" role="alert">
              {errors.name}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="register-email">
            Email
          </label>
          <input
            id="register-email"
            name="email"
            type="email"
            className="input"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              clearFieldError('email');
            }}
            aria-invalid={errors.email ? 'true' : undefined}
            aria-describedby={
              errors.email ? 'register-email-error' : 'register-email-hint'
            }
            required
            disabled={pending}
          />
          {errors.email ? (
            <p id="register-email-error" className="form-error" role="alert">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="register-password">
            Password
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            className="input"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError('password');
            }}
            aria-invalid={errors.password ? 'true' : undefined}
            aria-describedby={
              errors.password ? 'register-password-error' : 'register-password-hint'
            }
            required
            disabled={pending}
          />
          {errors.password ? (
            <p id="register-password-error" className="form-error" role="alert">
              {errors.password}
            </p>
          ) : (
            <p id="register-password-hint" className="form-hint">
              Use at least 8 characters.
            </p>
          )}
        </div>

        <button type="submit" className="btn btn--primary btn--block auth-form__submit" disabled={pending}>
          {pending ? <Spinner size={16} /> : null}
          {pending ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="auth-form__switch">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </>
  );
}
