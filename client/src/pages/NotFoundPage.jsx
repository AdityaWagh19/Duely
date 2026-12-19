import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import { useAuth } from '../context/AuthContext';

export default function NotFoundPage() {
  const { status } = useAuth();
  const authenticated = status === 'authenticated';

  return (
    <main className="not-found">
      <div className="not-found__card card">
        <span className="not-found__eyebrow">404</span>
        <h1 className="not-found__title">This page doesn&apos;t exist.</h1>
        <p className="not-found__copy">
          The link may be out of date, or the page may have moved. Head back to familiar ground.
        </p>
        <div className="not-found__actions">
          <Link to="/" className="btn btn--ghost">
            Back to home
          </Link>
          {authenticated ? (
            <Link to="/dashboard" className="btn btn--primary">
              <Icon name="dashboard" size={17} />
              Open dashboard
            </Link>
          ) : (
            <Link to="/login" className="btn btn--primary">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}
