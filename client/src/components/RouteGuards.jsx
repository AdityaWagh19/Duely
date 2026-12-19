import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Brand from './Brand';
import Spinner from './Spinner';

export function FullPageLoader({ label = 'Loading…' }) {
  return (
    <div className="loader-page" role="status" aria-live="polite">
      <Brand />
      <Spinner size={22} className="spinner--brand" />
      <span>{label}</span>
    </div>
  );
}

export function Protected() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageLoader label="Loading your account…" />;
  if (status === 'anonymous') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }
  return <Outlet />;
}

export function PublicOnly() {
  const { status } = useAuth();

  if (status === 'loading') return <FullPageLoader label="Checking your session…" />;
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
