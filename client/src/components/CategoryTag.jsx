import { CATEGORY_COLOR_VAR } from '../utils/constants';

export default function CategoryTag({ category }) {
  const color = CATEGORY_COLOR_VAR[category] || 'var(--color-slate-gray)';
  return (
    <span className="category-tag">
      <span className="category-tag__dot" style={{ '--category-color': color }} aria-hidden="true" />
      {category}
    </span>
  );
}
