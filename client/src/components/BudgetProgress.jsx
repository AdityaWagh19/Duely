import { CATEGORY_COLOR_VAR } from '../utils/constants';
import { formatMoney, formatPercent } from '../utils/format';
import StatusBadge from './StatusBadge';

/**
 * Budget usage summary: spend vs limit, percent used, status badge and an
 * accessible progress bar whose fill color follows the budget status.
 */
export default function BudgetProgress({ budget, currency = 'INR', showCategory = true }) {
  const { category, monthlyLimit, monthlySpend, percentUsed, status } = budget;
  const percent = Number(percentUsed);
  const safePercent = Number.isFinite(percent) ? percent : 0;
  const clampedPercent = Math.max(0, Math.min(100, safePercent));
  const ariaValue = Math.round(clampedPercent * 100) / 100;
  const fillWidth = ariaValue;
  const color = CATEGORY_COLOR_VAR[category] || 'var(--color-slate-gray)';
  const percentLabel = `${formatPercent(safePercent)}%`;

  return (
    <div className="budget-progress">
      <div className={`budget-progress__top${showCategory ? '' : ' budget-progress__top--end'}`}>
        {showCategory ? (
          <span className="budget-progress__category">
            <span
              className="budget-progress__dot"
              style={{ '--category-color': color }}
              aria-hidden="true"
            />
            {category}
          </span>
        ) : null}
        <StatusBadge kind="budget" status={status} />
      </div>

      <div className="budget-progress__meta">
        <span className="budget-progress__amounts">
          <strong>{formatMoney(monthlySpend, currency)}</strong>
          <span className="budget-progress__limit">
            {' '}
            of {formatMoney(monthlyLimit, currency)}
          </span>
        </span>
        <span className="budget-progress__percent">{percentLabel}</span>
      </div>

      <div
        className="progress__track"
        role="progressbar"
        aria-label={`${category} monthly budget`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={ariaValue}
        aria-valuetext={`${percentLabel} of ${formatMoney(monthlyLimit, currency)} used`}
      >
        <div
          className={`progress__fill progress__fill--${status}`}
          style={{ width: `${fillWidth}%` }}
        />
      </div>
    </div>
  );
}
