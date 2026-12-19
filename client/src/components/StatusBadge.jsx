import { BUDGET_STATUS_META, SUBSCRIPTION_STATUS_META } from '../utils/constants';

/**
 * Status pill with a dot and text label — color is never the only signal.
 * kind: 'subscription' (active/paused/cancelled) or 'budget' (ok/warning/exceeded).
 */
export default function StatusBadge({ status, kind = 'subscription' }) {
  const map = kind === 'budget' ? BUDGET_STATUS_META : SUBSCRIPTION_STATUS_META;
  const meta = map[status] || { label: String(status), tone: 'neutral' };
  return (
    <span className={`badge badge--${meta.tone}`}>
      <span className="badge__dot" aria-hidden="true" />
      {meta.label}
    </span>
  );
}
