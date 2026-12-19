export default function MetricCard({ label, value, helper, tone = 'ink' }) {
  const toneClass = tone === 'ink' ? '' : ` metric-card__value--${tone}`;
  return (
    <div className={`metric-card metric-card--${tone}`}>
      <span className="metric-card__eyebrow">{label}</span>
      <span className={`metric-card__value${toneClass}`}>{value}</span>
      {helper ? <span className="metric-card__helper">{helper}</span> : null}
    </div>
  );
}
