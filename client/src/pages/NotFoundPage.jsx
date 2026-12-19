import { Link } from 'react-router-dom';
import Icon from '../components/Icon';

export default function NotFoundPage() {
  return (
    <main className="not-found">
      <div className="not-found__card card">
        <span className="not-found__eyebrow">404</span>
        <h1 className="not-found__title">This page doesn&apos;t exist.</h1>
        <p className="not-found__copy">
          The link may be out of date, or the page may have moved.
        </p>
        <div className="not-found__actions">
          <Link to="/dashboard" className="btn btn--ghost">
            <Icon name="dashboard" size={17} />
            Back to dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
