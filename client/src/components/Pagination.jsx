import Icon from './Icon';

/**
 * Previous/next pager with page summary. Hidden when there is only one page.
 */
export default function Pagination({ page, totalPages, total, itemLabel = 'items', onPageChange }) {
  if (!totalPages || totalPages <= 1) return null;

  const safePage = Math.min(Math.max(page, 1), totalPages);
  const countLabel = total !== undefined ? `${total} ${itemLabel}` : '';

  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination__summary">{countLabel}</span>
      <div className="pagination__controls">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
        >
          <Icon name="chevron-left" size={16} />
          Previous
        </button>
        <span className="pagination__status" aria-live="polite">
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
        >
          Next
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </nav>
  );
}
