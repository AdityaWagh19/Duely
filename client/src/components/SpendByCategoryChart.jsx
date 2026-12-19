import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { CATEGORY_COLOR_VAR } from '../utils/constants';
import { formatMoney, formatPercent } from '../utils/format';
import EmptyState from './EmptyState';

function colorFor(category) {
  return CATEGORY_COLOR_VAR[category] || 'var(--chart-8)';
}

function ChartTooltip({ active, payload, currency }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="chart-tooltip" role="tooltip">
      <span
        className="chart-tooltip__dot"
        style={{ background: colorFor(item.category) }}
        aria-hidden="true"
      />
      <div>
        <div className="chart-tooltip__name">{item.category}</div>
        <div className="chart-tooltip__value">{formatMoney(item.monthlySpend, currency)} / mo</div>
      </div>
    </div>
  );
}

/**
 * Spend-by-category donut with a center total and a text legend list.
 * Every slice has a text equivalent in the legend (category, amount, share).
 */
export default function SpendByCategoryChart({ data = [], currency = 'INR' }) {
  const total = data.reduce((sum, item) => sum + (Number(item.monthlySpend) || 0), 0);

  if (!data.length || total <= 0) {
    return (
      <EmptyState
        compact
        icon="chart"
        title="No spend to chart"
        description="Add an active subscription to see how your monthly spend breaks down by category."
      />
    );
  }

  const sorted = [...data].sort((a, b) => b.monthlySpend - a.monthlySpend);
  const summaryLabel = sorted
    .map((item) => `${item.category} ${formatMoney(item.monthlySpend, currency)}`)
    .join(', ');

  return (
    <div className="spend-chart">
      <div
        className="spend-chart__donut"
        role="img"
        aria-label={`Monthly spend by category: ${summaryLabel}`}
      >
        <ResponsiveContainer width="100%" height={232}>
          <PieChart accessibilityLayer>
            <Pie
              data={sorted}
              dataKey="monthlySpend"
              nameKey="category"
              cx="50%"
              cy="50%"
              innerRadius="66%"
              outerRadius="90%"
              paddingAngle={2}
              stroke="var(--color-pure-white)"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {sorted.map((item) => (
                <Cell key={item.category} fill={colorFor(item.category)} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip currency={currency} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="spend-chart__center" aria-hidden="true">
          <span className="spend-chart__center-label">Monthly</span>
          <span className="spend-chart__center-value">{formatMoney(total, currency)}</span>
        </div>
      </div>

      <ul className="spend-chart__legend" aria-label="Monthly spend by category">
        {sorted.map((item) => {
          const share = total > 0 ? (item.monthlySpend / total) * 100 : 0;
          return (
            <li key={item.category} className="spend-chart__legend-item">
              <span
                className="spend-chart__legend-dot"
                style={{ background: colorFor(item.category) }}
                aria-hidden="true"
              />
              <span className="spend-chart__legend-name">{item.category}</span>
              <span className="spend-chart__legend-share">{formatPercent(share)}%</span>
              <span className="spend-chart__legend-value">
                {formatMoney(item.monthlySpend, currency)}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
