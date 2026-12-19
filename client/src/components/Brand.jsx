export function BrandMark({ size = 30, className = '' }) {
  return (
    <span
      className={`brand__mark${className ? ` ${className}` : ''}`}
      aria-hidden="true"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" focusable="false">
        <rect width="32" height="32" rx="9" fill="var(--color-electric-cobalt)" />
        <circle
          cx="16"
          cy="16"
          r="8.2"
          fill="none"
          stroke="var(--color-pure-white)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeDasharray="38 13.5"
          transform="rotate(-80 16 16)"
        />
        <circle cx="22.7" cy="11.3" r="2.1" fill="var(--color-pure-white)" />
      </svg>
    </span>
  );
}

export default function Brand({ className = '' }) {
  return (
    <span className={`brand${className ? ` ${className}` : ''}`}>
      <BrandMark />
      <span className="brand__word">duely</span>
    </span>
  );
}
