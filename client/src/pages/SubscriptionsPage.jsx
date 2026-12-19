import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { deleteSubscription, listSubscriptions } from '../api/subscriptions.api';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import ErrorPanel from '../components/ErrorPanel';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import Skeleton from '../components/Skeleton';
import SubscriptionForm from '../components/SubscriptionForm';
import SubscriptionTable from '../components/SubscriptionTable';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CATEGORIES,
  DEFAULT_PAGE_SIZE,
  SORT_OPTIONS,
  SUBSCRIPTION_STATUSES,
  SUBSCRIPTION_STATUS_META,
} from '../utils/constants';
import { getApiError } from '../utils/errors';

const DEFAULT_SORT = 'nextRenewalDate';
const MAX_PAGE = 1000;
const SORT_VALUE_SET = new Set(SORT_OPTIONS.map((option) => option.value));
const STATUS_OPTIONS = SUBSCRIPTION_STATUSES.map((value) => ({
  value,
  label: SUBSCRIPTION_STATUS_META[value].label,
}));

function TableSkeleton() {
  return (
    <div className="table-skeleton" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="table-skeleton__row">
          <div className="table-skeleton__title">
            <Skeleton width="70%" height={14} />
            <Skeleton width="45%" height={11} />
          </div>
          <Skeleton width={84} height={22} />
          <Skeleton width={72} height={14} />
          <Skeleton width={72} height={14} />
          <Skeleton width={96} height={14} />
          <Skeleton width={68} height={22} />
          <div className="table-skeleton__actions">
            <Skeleton width={38} height={38} radius={19} />
            <Skeleton width={38} height={38} radius={19} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SubscriptionsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';

  const [searchParams, setSearchParams] = useSearchParams();

  const qParam = searchParams.get('q') || '';
  const q = qParam.trim().slice(0, 80);
  const categoryParam = searchParams.get('category');
  const category = CATEGORIES.includes(categoryParam) ? categoryParam : '';
  const statusParam = searchParams.get('status');
  const status = SUBSCRIPTION_STATUSES.includes(statusParam) ? statusParam : '';
  const sortParam = searchParams.get('sort');
  const sort = SORT_VALUE_SET.has(sortParam) ? sortParam : DEFAULT_SORT;
  const pageParam = Number(searchParams.get('page'));
  const page =
    Number.isInteger(pageParam) && pageParam >= 1 ? Math.min(pageParam, MAX_PAGE) : 1;

  const [searchInput, setSearchInput] = useState(() => q);
  const [data, setData] = useState({ items: [], meta: null, loading: true, error: '' });
  const [reloadKey, setReloadKey] = useState(0);
  const [modal, setModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const updateParams = useCallback(
    (updates) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(updates)) {
            if (value === undefined || value === null || value === '') next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Debounced search: keep the input responsive and push the trimmed query to the URL.
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === q) return undefined;
    const timer = setTimeout(() => {
      updateParams({ q: trimmed || undefined, page: undefined });
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, q, updateParams]);

  // Keep the input in sync when the URL changes externally (Clear, back/forward).
  useEffect(() => {
    setSearchInput((current) => (current.trim() === q ? current : q));
  }, [q]);

  // Deep link from the connector catalog or other pages:
  // /subscriptions?new=1 opens the add dialog, optionally prefilled with name/vendor/category.
  useEffect(() => {
    if (searchParams.get('new') !== '1') return;
    const name = (searchParams.get('name') || '').trim().slice(0, 80);
    const vendor = (searchParams.get('vendor') || '').trim().slice(0, 80);
    const categoryParam = searchParams.get('category');
    const category = CATEGORIES.includes(categoryParam) ? categoryParam : '';
    const preset = name || vendor || category ? { name, vendor, category } : null;
    setModal({ type: 'create', preset });
    updateParams({ new: undefined, name: undefined, vendor: undefined, category: undefined });
  }, [searchParams, updateParams]);

  useEffect(() => {
    let active = true;
    setData((current) => ({ ...current, loading: true, error: '' }));

    const params = { page, limit: DEFAULT_PAGE_SIZE, sort };
    if (q) params.q = q;
    if (category) params.category = category;
    if (status) params.status = status;

    listSubscriptions(params)
      .then(({ data: items, meta }) => {
        if (!active) return;
        setData({ items, meta, loading: false, error: '' });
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
  }, [q, category, status, sort, page, reloadKey]);

  // Clamp an out-of-range page (for example after deleting the last row or a stale link).
  const totalPages = data.meta ? data.meta.totalPages : null;
  useEffect(() => {
    if (data.loading || data.error || totalPages === null) return;
    const lastPage = Math.max(1, totalPages);
    if (page > lastPage) {
      updateParams({ page: lastPage <= 1 ? undefined : lastPage });
    }
  }, [data.loading, data.error, totalPages, page, updateParams]);

  function clearFilters() {
    setSearchInput('');
    updateParams({
      q: undefined,
      category: undefined,
      status: undefined,
      sort: undefined,
      page: undefined,
    });
  }

  function handleSaved(saved, mode) {
    setModal(null);
    toast.success(mode === 'edit' ? `Updated ${saved.name}.` : `Added ${saved.name}.`);
    if (mode === 'create' && page !== 1) {
      updateParams({ page: undefined });
    } else {
      setReloadKey((key) => key + 1);
    }
  }

  function requestDelete(subscription) {
    setDeleteError('');
    setDeleteTarget(subscription);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteSubscription(deleteTarget.id);
      const deletedName = deleteTarget.name;
      const wasLastRowOnPage = data.items.length === 1 && page > 1;
      toast.success(`Deleted ${deletedName}.`);
      setDeleteTarget(null);
      if (wasLastRowOnPage) {
        const previousPage = page - 1;
        updateParams({ page: previousPage <= 1 ? undefined : previousPage });
      } else {
        setReloadKey((key) => key + 1);
      }
    } catch (error) {
      setDeleteError(getApiError(error).message);
    } finally {
      setDeleting(false);
    }
  }

  const total = data.meta ? data.meta.total : null;
  const subtitle =
    typeof total === 'number'
      ? `${total} ${total === 1 ? 'subscription' : 'subscriptions'} tracked`
      : 'Every tool you pay for, in one list.';
  const hasFilters = Boolean(
    q || category || status || sort !== DEFAULT_SORT || searchInput.trim(),
  );
  const filtered = Boolean(q || category || status || searchInput.trim());

  return (
    <>
      <PageHeader
        title="Subscriptions"
        subtitle={subtitle}
        actions={
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => setModal({ type: 'create' })}
          >
            <Icon name="plus" size={17} />
            Add subscription
          </button>
        }
      />

      <div
        className={`table-card${
          data.loading && !data.error && data.items.length > 0 ? ' table-card--refreshing' : ''
        }`}
      >
        <div className="table-toolbar">
          <div className="filter-bar" role="search" aria-label="Filter subscriptions">
            <div className="input-icon-wrap filter-bar__search">
              <span className="input-icon-wrap__icon" aria-hidden="true">
                <Icon name="search" size={17} />
              </span>
              <label className="sr-only" htmlFor="subscriptions-search">
                Search subscriptions
              </label>
              <input
                id="subscriptions-search"
                type="search"
                className="input"
                placeholder="Search by name, vendor or owner"
                maxLength={80}
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
              />
            </div>

            <label className="sr-only" htmlFor="subscriptions-category">
              Category
            </label>
            <select
              id="subscriptions-category"
              className="select"
              value={category}
              onChange={(event) =>
                updateParams({ category: event.target.value || undefined, page: undefined })
              }
            >
              <option value="">All categories</option>
              {CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="subscriptions-status">
              Status
            </label>
            <select
              id="subscriptions-status"
              className="select"
              value={status}
              onChange={(event) =>
                updateParams({ status: event.target.value || undefined, page: undefined })
              }
            >
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <label className="sr-only" htmlFor="subscriptions-sort">
              Sort
            </label>
            <select
              id="subscriptions-sort"
              className="select"
              value={sort}
              onChange={(event) =>
                updateParams({
                  sort: event.target.value === DEFAULT_SORT ? undefined : event.target.value,
                  page: undefined,
                })
              }
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            {hasFilters ? (
              <button type="button" className="btn btn--text btn--brand" onClick={clearFilters}>
                Clear
              </button>
            ) : null}
          </div>
        </div>

        <span className="sr-only" role="status">
          {data.loading ? 'Loading subscriptions…' : ''}
        </span>

        {data.error ? (
          <ErrorPanel
            title="Couldn't load subscriptions"
            message={data.error}
            onRetry={() => setReloadKey((key) => key + 1)}
          />
        ) : data.loading && data.items.length === 0 ? (
          <TableSkeleton />
        ) : data.items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon="search"
              title="No subscriptions match your filters"
              description="Try a different search term or clear the filters to see everything again."
              actions={
                <button type="button" className="btn btn--ghost" onClick={clearFilters}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon="subscriptions"
              title="No subscriptions yet"
              description="Add a tool manually, or let Duely find them from your receipts, mailbox and bank statements."
              actions={
                <>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => setModal({ type: 'create' })}
                  >
                    <Icon name="plus" size={17} />
                    Add subscription
                  </button>
                  <Link to="/connections" className="btn btn--ghost">
                    <Icon name="connectors" size={17} />
                    Open connectors
                  </Link>
                </>
              }
            />
          )
        ) : (
          <>
            <div aria-busy={data.loading || undefined}>
              <SubscriptionTable
                subscriptions={data.items}
                currency={currency}
                onEdit={(subscription) => setModal({ type: 'edit', subscription })}
                onDelete={requestDelete}
              />
            </div>
            <Pagination
              page={data.meta?.page ?? page}
              totalPages={data.meta?.totalPages ?? 0}
              total={data.meta?.total}
              itemLabel="subscriptions"
              onPageChange={(nextPage) =>
                updateParams({ page: nextPage <= 1 ? undefined : nextPage })
              }
            />
          </>
        )}
      </div>

      {modal?.type === 'create' ? (
        <SubscriptionForm
          currency={currency}
          preset={modal.preset}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}

      {modal?.type === 'edit' ? (
        <SubscriptionForm
          subscription={modal.subscription}
          currency={currency}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          title={`Delete ${deleteTarget.name}?`}
          confirmLabel="Delete"
          pendingLabel="Deleting…"
          pending={deleting}
          error={deleteError}
          onClose={() => {
            if (deleting) return;
            setDeleteTarget(null);
            setDeleteError('');
          }}
          onConfirm={handleConfirmDelete}
        >
          <p>
            This permanently removes <strong>{deleteTarget.name}</strong> and its renewal alerts.
            This can&apos;t be undone.
          </p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
