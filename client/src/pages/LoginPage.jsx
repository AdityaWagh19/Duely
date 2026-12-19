import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fieldErrors, getApiError } from '../utils/errors';
import Icon from '../components/Icon';
import Spinner from '../components/Spinner';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEMO_CREDENTIALS = Object.freeze({
  email: 'demo@duely.app',
  password: 'DemoPass123!',
});

function validate(values) {
  const errors = {};
  if (!values.email.trim()) errors.email = 'Email is required.';
  else if (!EMAIL_PATTERN.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  if (!values.password) errors.password = 'Password is required.';
  return errors;
}

function redirectAfterLogin(location) {
  const from = location.state && location.state.from;
  if (typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//')) return '/dashboard';
  if (from === '/login' || from === '/register') return '/dashboard';
  return from;
}

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [pending, setPending] = useState(false);
  const [demoPending, setDemoPending] = useState(false);
  const demoStarted = useRef(false);

  function clearFieldError(field) {
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));
    if (formError) setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const values = { email: email.trim(), password };
    const clientErrors = validate(values);
    setErrors(clientErrors);
    setFormError('');
    if (Object.keys(clientErrors).length > 0) return;

    setPending(true);
    try {
      await login(values);
      navigate(redirectAfterLogin(location), { replace: true });
    } catch (error) {
      const apiError = getApiError(error);
      const fields = fieldErrors(apiError.details);
      const mapped = {};
      if (fields.email) mapped.email = fields.email;
      if (fields.password) mapped.password = fields.password;
      if (Object.keys(mapped).length > 0) setErrors(mapped);
      else setFormError(apiError.message);
    } finally {
      setPending(false);
    }
  }

  async function handleDemoLogin() {
    if (demoPending) return;
    setErrors({});
    setFormError('');
    setEmail(DEMO_CREDENTIALS.email);
    setPassword(DEMO_CREDENTIALS.password);
    setDemoPending(true);
    try {
      await login(DEMO_CREDENTIALS);
      navigate('/dashboard', { replace: true });
    } catch {
      setFormError(
        'The demo workspace is not available right now. Sign in with your own account or create one.',
      );
    } finally {
      setDemoPending(false);
    }
  }

  useEffect(() => {
    if (searchParams.get('demo') !== '1' || demoStarted.current) return;
    demoStarted.current = true;
    handleDemoLogin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const busy = pending || demoPending;

  return (
    <>
      <div className="auth-form__heading">
        <h1 className="auth-form__title">Welcome back</h1>
        <p className="auth-form__subtitle">
          Sign in to see your monthly spend, renewals and budgets.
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
          <label className="label" htmlFor="login-email">
            Email
          </label>
          <input
            id="login-email"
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
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            required
            disabled={busy}
          />
          {errors.email ? (
            <p id="login-email-error" className="form-error" role="alert">
              {errors.email}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="label" htmlFor="login-password">
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            className="input"
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError('password');
            }}
            aria-invalid={errors.password ? 'true' : undefined}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
            required
            disabled={busy}
          />
          {errors.password ? (
            <p id="login-password-error" className="form-error" role="alert">
              {errors.password}
            </p>
          ) : null}
        </div>

        <button type="submit" className="btn btn--primary btn--block auth-form__submit" disabled={busy}>
          {pending ? <Spinner size={16} /> : null}
          {pending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="auth-divider" role="separator" aria-label="Other sign in options">
        <span>or</span>
      </div>

      <button
        type="button"
        className="btn btn--ghost btn--block auth-demo-btn"
        onClick={handleDemoLogin}
        disabled={busy}
      >
        {demoPending ? <Spinner size={16} /> : <Icon name="sparkles" size={17} />}
        {demoPending ? 'Opening the demo…' : 'Try the live demo'}
      </button>
      <p className="auth-demo-hint">
        Opens a ready-made workspace with sample subscriptions so you can explore right away.
      </p>

      <p className="auth-form__switch">
        New to Duely? <Link to="/register">Create an account</Link>
      </p>
    </>
  );
}
