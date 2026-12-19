export default function Brand({ className = '' }) {
  return (
    <span className={`brand${className ? ` ${className}` : ''}`}>
      <span className="brand__mark" aria-hidden="true">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" focusable="false">
          <path
            d="M6 18V6h6.3c3.7 0 6.2 2.3 6.2 6s-2.5 6-6.2 6H6Zm4.1-3.1h2.1c1.7 0 2.8-1 2.8-2.9s-1.1-2.9-2.8-2.9h-2.1v5.8Z"
            fill="currentColor"
          />
        </svg>
      </span>
      <span className="brand__word">Duely</span>
    </span>
  );
}
