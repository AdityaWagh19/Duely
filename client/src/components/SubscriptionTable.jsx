import { CYCLE_LABELS } from '../utils/constants';
import { daysUntilDateOnly, formatDateOnly, formatMoney, relativeDueLabel } from '../utils/format';
import CategoryTag from './CategoryTag';
import Icon from './Icon';
import StatusBadge from './StatusBadge';

function metaFor(subscription) {
  const parts = [];
  if (subscription.vendor) parts.push(subscription.vendor);
  if (subscription.owner) parts.push(subscription.owner);
  if (Number(subscription.seats) > 1) parts.push(`${subscription.seats} seats`);
  return parts.join(' · ');
}

function dueInfoFor(subscription) {
  const days = daysUntilDateOnly(subscription.nextRenewalDate);
  if (days === null) return null;
  if (days < 0) {
    return subscription.status === 'active'
      ? { label: 'Overdue', tone: ' due-pill--overdue' }
      : null;
  }
  if (days > 7) return null;
  return { label: relativeDueLabel(days), tone: days <= 1 ? ' due-pill--soon' : '' };
}

/**
 * Responsive subscriptions table. Header row is visually hidden at <= 760px
 * and each cell uses `data-label` so rows read as stacked cards on mobile.
 */
export default function SubscriptionTable({ subscriptions, currency = 'INR', onEdit, onDelete }) {
  return (
    <div className="table-scroll">
      <table className="table subscriptions-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Category</th>
            <th scope="col" className="table__cell--num">Cost</th>
            <th scope="col" className="table__cell--num">Monthly</th>
            <th scope="col">Next renewal</th>
            <th scope="col">Status</th>
            <th scope="col" className="table__cell--right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {subscriptions.map((subscription) => {
            const meta = metaFor(subscription);
            const due = dueInfoFor(subscription);
            const cycleLabel = CYCLE_LABELS[subscription.billingCycle] || 'cycle';
            return (
              <tr key={subscription.id}>
                <td className="table__cell--title" data-label="Name">
                  <div className="table__primary">{subscription.name}</div>
                  {meta ? <div className="table__meta">{meta}</div> : null}
                </td>
                <td data-label="Category">
                  <CategoryTag category={subscription.category} />
                </td>
                <td data-label="Cost" className="table__cell--num">
                  <span className="nowrap">
                    {formatMoney(subscription.cost, currency)}{' '}
                    <span className="table__cycle">/ {cycleLabel}</span>
                  </span>
                </td>
                <td data-label="Monthly" className="table__cell--num">
                  <span className="table__emphasis nowrap">
                    {formatMoney(subscription.monthlyCost, currency)}
                  </span>
                </td>
                <td data-label="Next renewal">
                  <span className="renewal-cell">
                    <span>{formatDateOnly(subscription.nextRenewalDate)}</span>
                    {due ? <span className={`due-pill${due.tone}`}>{due.label}</span> : null}
                  </span>
                </td>
                <td data-label="Status">
                  <StatusBadge status={subscription.status} />
                </td>
                <td data-label="Actions">
                  <div className="table__actions">
                    <button
                      type="button"
                      className="btn btn--icon btn--ghost"
                      aria-label={`Edit ${subscription.name}`}
                      title="Edit"
                      onClick={() => onEdit(subscription)}
                    >
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon btn--ghost btn--icon-danger"
                      aria-label={`Delete ${subscription.name}`}
                      title="Delete"
                      onClick={() => onDelete(subscription)}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
