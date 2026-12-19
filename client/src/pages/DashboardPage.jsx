import { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getByCategory, getSummary, getUpcoming } from '../api/analytics.api';
import { listBudgets } from '../api/budgets.api';
import BudgetProgress from '../components/BudgetProgress';
import CategoryTag from '../components/CategoryTag';
import EmptyState from '../components/EmptyState';
import ErrorPanel from '../components/ErrorPanel';
import Icon from '../components/Icon';
import MetricCard from '../components/MetricCard';
import PageHeader from '../components/PageHeader';
import Skeleton from '../components/Skeleton';
import SubscriptionForm from '../components/SubscriptionForm';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getApiError } from '../utils/errors';
import { formatDateOnly, formatLongDate, formatMoney, relativeDueLabel } from '../utils/format';

// Recharts is only needed by the dashboard chart; load it on demand to keep the main bundle lean.
const SpendByCategoryChart = lazy(() => import('../components/SpendByCategoryChart'));

const INITIAL_STATE = {
  loading: true,
  error: '',
  summary: null,
  categories: [],
  upcoming: [],
  budgets: [],
};

function DashboardSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Loading your dashboard…
      </span>
      <div className="metric-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="metric-card">
            <Skeleton width={110} height={12} />
            <Skeleton width="72%" height={34} />
            <Skeleton width={150} height={12} />
          </div>
        ))}
      </div>
      <div className="dashboard-grid" aria-hidden="true">
        <div className="card">
          <div className="stack">
            <Skeleton width={150} height={20} />
            <Skeleton width={220} height={12} />
            <Skeleton width="100%" height={232} radius={16} />
          </div>
        </div>
        <div className="card">
          <div className="stack">
            <Skeleton width={170} height={20} />
            <Skeleton width={100} height={12} />
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="upcoming-item">
                <Skeleton width={38} height={38} radius={12} />
                <div className="upcoming-item__copy">
                  <Skeleton width="60%" height={14} />
                  <Skeleton width="45%" height={11} />
                </div>
                <Skeleton width={64} height={16} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="card" aria-hidden="true">
        <div className="stack">
          <Skeleton width={170} height={20} />
          <Skeleton width="100%" height={76} radius={12} />
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';

  const [data, setData] = useState(INITIAL_STATE);
  const [reloadKey, setReloadKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setData((current) => ({ ...current, loading: true, error: '' }));
    Promise.all([getSummary(), getByCategory(), getUpcoming(30), listBudgets()])
      .then(([summary, categories, upcoming, budgets]) => {
        if (!active) return;
        setData({ loading: false, error: '', summary, categories, upcoming, budgets });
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

  function handleSaved(saved) {
    setModalOpen(false);
    toast.success(`Added ${saved.name}.`);
    setReloadKey((key) => key + 1);
  }

  const header = (
    <PageHeader
      title="Dashboard"
      subtitle={`Your subscription burn at a glance. ${formatLongDate(new Date())}.`}
      actions={
        <>
          <Link to="/connections" className="btn btn--ghost">
            <Icon name="connectors" size={17} />
            Connect apps
          </Link>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setModalOpen(true)}
          >
            <Icon name="plus" size={17} />
            Add subscription
          </button>
        </>
      }
    />
  );

  let content;

  if (data.loading) {
    content = <DashboardSkeleton />;
  } else if (data.error) {
    content = (
      <div className="card">
        <ErrorPanel
          title="Couldn't load your dashboard"
          message={data.error}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      </div>
    );
  } else {
    const { summary, categories, upcoming, budgets } = data;
    const isEmpty = summary.activeCount === 0 && upcoming.length === 0;

    if (isEmpty) {
      content = (
        <section className="onboarding-hero" aria-labelledby="onboarding-title">
          <span className="onboarding-hero__eyebrow">Welcome to Duely</span>
          <h2 id="onboarding-title" className="onboarding-hero__title">
            Find the subscriptions you already pay for.
          </h2>
          <p className="onboarding-hero__copy">
            Connect your inbox, scan a receipt or upload a statement. Duely turns every billing
            cycle into one monthly number, flags renewals before they charge, and tracks budgets
            by category.
          </p>
          <div className="onboarding-hero__actions">
            <Link to="/connections" className="btn btn--primary">
              <Icon name="connectors" size={17} />
              Open connectors
            </Link>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setModalOpen(true)}
            >
              <Icon name="plus" size={17} />
              Add manually
            </button>
          </div>
          <div className="onboarding-hero__steps" aria-hidden="true">
            <span>
              <b>1</b> Connect a mailbox or scan a receipt
            </span>
            <span>
              <b>2</b> Review every match before saving
            </span>
            <span>
              <b>3</b> Track renewals and budgets in one place
            </span>
          </div>
        </section>
      );
    } else {
      const topBudgets = [...budgets]
        .sort(
          (a, b) =>
            Number(b.percentUsed) - Number(a.percentUsed) ||
            a.category.localeCompare(b.category),
        )
        .slice(0, 4);
      const upcomingPreview = upcoming.slice(0, 5);

      content = (
        <>
          <div className="metric-grid">
            <MetricCard
              label="Monthly spend"
              value={formatMoney(summary.monthlyTotal, currency)}
              tone="cobalt"
              helper="Normalized across billing cycles"
            />
            <MetricCard
              label="Yearly projection"
              value={formatMoney(summary.yearlyProjection, currency)}
              tone="violet"
              helper="If your current stack stays the same"
            />
            <MetricCard
              label="Active subscriptions"
              value={String(summary.activeCount)}
              tone="mint"
              helper="Paused and cancelled are excluded"
            />
            <MetricCard
              label="Renewing in 30 days"
              value={String(upcoming.length)}
              tone="amber"
              helper="Upcoming charges on your calendar"
            />
          </div>

          <div className="dashboard-grid">
            <section className="card" aria-labelledby="spend-by-category-title">
              <div className="card__header">
                <div>
                  <h2 id="spend-by-category-title" className="card__title">
                    Spend by category
                  </h2>
                  <p className="card__subtitle">
                    Active subscriptions, normalized to a monthly amount.
                  </p>
                </div>
              </div>
              <Suspense fallback={<Skeleton width="100%" height={232} radius={16} />}>
                <SpendByCategoryChart data={categories} currency={currency} />
              </Suspense>
            </section>

            <section className="card" aria-labelledby="upcoming-title">
              <div className="card__header">
                <div>
                  <h2 id="upcoming-title" className="card__title">
                    Upcoming renewals
                  </h2>
                  <p className="card__subtitle">
                    Next 30 days · {upcoming.length} {upcoming.length === 1 ? 'renewal' : 'renewals'}
                  </p>
                </div>
                <Link to="/subscriptions?sort=nextRenewalDate" className="btn btn--text btn--brand">
                  View all
                </Link>
              </div>
              {upcoming.length === 0 ? (
                <EmptyState
                  compact
                  icon="calendar"
                  title="Nothing due in the next 30 days"
                  description="New renewals will appear here as they approach."
                />
              ) : (
                <ul className="upcoming-list">
                  {upcomingPreview.map((item) => (
                    <li key={item.id} className="upcoming-item">
                      <span className="upcoming-item__icon" aria-hidden="true">
                        <Icon name="calendar" size={18} />
                      </span>
                      <div className="upcoming-item__copy">
                        <p className="upcoming-item__name">{item.name}</p>
                        <div className="upcoming-item__meta">
                          <CategoryTag category={item.category} />
                          <span className="upcoming-item__date">
                            {formatDateOnly(item.nextRenewalDate)}
                          </span>
                        </div>
                      </div>
                      <div className="upcoming-item__side">
                        <span className="upcoming-item__amount">
                          {formatMoney(item.monthlyCost, currency)}
                          <span> / mo</span>
                        </span>
                        <span
                          className={`due-pill${item.daysUntil <= 1 ? ' due-pill--soon' : ''}`}
                        >
                          {relativeDueLabel(item.daysUntil)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="card" aria-labelledby="budgets-glance-title">
            <div className="card__header">
              <div>
                <h2 id="budgets-glance-title" className="card__title">
                  Budgets at a glance
                </h2>
                <p className="card__subtitle">Closest to their monthly limits first.</p>
              </div>
              <Link to="/budgets" className="btn btn--text btn--brand">
                Manage budgets
              </Link>
            </div>
            {topBudgets.length === 0 ? (
              <div className="prompt-row">
                <p>
                  No budgets yet. Set monthly limits per category to spot overspend before it
                  happens.
                </p>
                <Link to="/budgets" className="btn btn--ghost btn--sm">
                  <Icon name="plus" size={15} />
                  Set a budget
                </Link>
              </div>
            ) : (
              <div className="budget-glance-list">
                {topBudgets.map((budget) => (
                  <div key={budget.category} className="budget-glance-item">
                    <BudgetProgress budget={budget} currency={currency} />
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      );
    }
  }

  return (
    <>
      {header}
      {content}
      {modalOpen ? (
        <SubscriptionForm
          currency={currency}
          onClose={() => setModalOpen(false)}
          onSaved={handleSaved}
        />
      ) : null}
    </>
  );
}
