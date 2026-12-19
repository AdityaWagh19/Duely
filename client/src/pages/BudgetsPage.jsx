import { useEffect, useState } from 'react';
import { getByCategory } from '../api/analytics.api';
import { deleteBudget, listBudgets } from '../api/budgets.api';
import BudgetForm from '../components/BudgetForm';
import BudgetProgress from '../components/BudgetProgress';
import ConfirmDialog from '../components/ConfirmDialog';
import ErrorPanel from '../components/ErrorPanel';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import Skeleton from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CATEGORIES, CATEGORY_COLOR_VAR } from '../utils/constants';
import { getApiError } from '../utils/errors';
import { formatMoney } from '../utils/format';

const INITIAL_STATE = { loading: true, error: '', budgets: [], spend: [] };

function BudgetsSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Loading budgets…
      </span>
      <div className="budget-grid" aria-hidden="true">
        {CATEGORIES.map((category) => (
          <div key={category} className="card category-card">
            <div className="category-card__header">
              <div className="category-card__title">
                <Skeleton width={10} height={10} radius={5} />
                <Skeleton width={112} height={20} />
              </div>
              <Skeleton width={62} height={28} radius={14} />
            </div>
            <Skeleton width="55%" height={14} />
            <Skeleton width="100%" height={8} radius={100} />
            <Skeleton width="42%" height={14} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BudgetsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';

  const [data, setData] = useState(INITIAL_STATE);
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState('');

  useEffect(() => {
    let active = true;
    setData((current) => ({ ...current, loading: true, error: '' }));
    Promise.all([listBudgets(), getByCategory()])
      .then(([budgets, spend]) => {
        if (!active) return;
        setData({ loading: false, error: '', budgets, spend });
      })
      .catch((error) => {
        if (!active) return;
        setData((current) => ({
          ...current,
          loading: false,
          error: getApiError(error).message,
        }));
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const budgetByCategory = new Map(data.budgets.map((budget) => [budget.category, budget]));
  const spendByCategory = new Map(data.spend.map((row) => [row.category, row]));
  const firstUnsetCategory =
    CATEGORIES.find((category) => !budgetByCategory.has(category)) || CATEGORIES[0];

  function openCreate(category) {
    const targetCategory = category || firstUnsetCategory;
    setModal({
      mode: 'create',
      category: targetCategory,
      initialLimit: budgetByCategory.get(targetCategory)?.monthlyLimit ?? '',
    });
  }

  function handleSaved(saved) {
    setModal(null);
    toast.success(`Budget for ${saved.category} saved.`);
    setReloadKey((key) => key + 1);
  }

  async function handleConfirmRemove() {
    if (!removeTarget || removing) return;
    setRemoving(true);
    setRemoveError('');
    try {
      const category = removeTarget.category;
      await deleteBudget(category);
      toast.success(`Removed ${category} budget.`);
      setRemoveTarget(null);
      setReloadKey((key) => key + 1);
    } catch (error) {
      setRemoveError(getApiError(error).message);
    } finally {
      setRemoving(false);
    }
  }

  let content;

  if (data.loading) {
    content = <BudgetsSkeleton />;
  } else if (data.error) {
    content = (
      <div className="card">
        <ErrorPanel
          title="Couldn't load budgets"
          message={data.error}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    );
  } else {
    content = (
      <div className="budget-grid">
        {CATEGORIES.map((category) => {
          const budget = budgetByCategory.get(category);
          const spendRow = spendByCategory.get(category);
          const spendAmount = spendRow?.monthlySpend ?? 0;
          const count = spendRow?.count ?? 0;
          const color = CATEGORY_COLOR_VAR[category] || 'var(--color-slate-gray)';

          return (
            <article key={category} className="card category-card">
              <header className="category-card__header">
                <div className="category-card__title">
                  <span
                    className="category-card__dot"
                    style={{ '--category-color': color }}
                    aria-hidden="true"
                  />
                  <h2 className="category-card__name">{category}</h2>
                </div>
                {budget ? (
                  <div className="category-card__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => setModal({ mode: 'edit', budget })}
                    >
                      <Icon name="edit" size={15} />
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn--icon btn--ghost btn--icon-danger"
                      aria-label={`Remove ${category} budget`}
                      title="Remove budget"
                      onClick={() => {
                        setRemoveError('');
                        setRemoveTarget(budget);
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                ) : null}
              </header>

              <p className="category-card__spend">
                <strong>{formatMoney(spendAmount, currency)}</strong> / mo across {count}{' '}
                {count === 1 ? 'tool' : 'tools'}
              </p>

              {budget ? (
                <BudgetProgress budget={budget} currency={currency} showCategory={false} />
              ) : (
                <div className="category-card__empty">
                  <span>No budget set</span>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    onClick={() => openCreate(category)}
                  >
                    <Icon name="plus" size={15} />
                    Set budget
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Budgets"
        subtitle="Monthly limits per category. Status updates automatically from active subscriptions."
        actions={
          <button type="button" className="btn btn--primary" onClick={() => openCreate()}>
            <Icon name="plus" size={17} />
            Set budget
          </button>
        }
      />

      {content}

      {modal ? (
        <BudgetForm
          key={`${modal.mode}-${modal.budget?.category || modal.category || 'new'}`}
          mode={modal.mode}
          initialCategory={modal.mode === 'edit' ? modal.budget.category : modal.category}
          initialLimit={
            modal.mode === 'edit' ? modal.budget.monthlyLimit : modal.initialLimit
          }
          budgets={data.budgets}
          currency={currency}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}

      {removeTarget ? (
        <ConfirmDialog
          title={`Remove ${removeTarget.category} budget?`}
          confirmLabel="Remove budget"
          pendingLabel="Removing…"
          pending={removing}
          error={removeError}
          onClose={() => {
            if (removing) return;
            setRemoveTarget(null);
            setRemoveError('');
          }}
          onConfirm={handleConfirmRemove}
        >
          <p>
            This deletes the monthly limit for <strong>{removeTarget.category}</strong>. Your
            subscriptions are not affected.
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
