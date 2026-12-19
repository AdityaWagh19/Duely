import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications.api';
import { useToast } from '../context/ToastContext';
import { getApiError } from '../utils/errors';
import { formatDateOnly } from '../utils/format';
import Icon from './Icon';
import Skeleton from './Skeleton';

const POLL_INTERVAL_MS = 60_000;

export default function NotificationBell() {
  const toast = useToast();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef(null);
  const buttonRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    try {
      const result = await listNotifications();
      if (!mountedRef.current) return;
      setItems(result.data);
      setUnreadCount(result.unreadCount);
      setError('');
    } catch (err) {
      if (!mountedRef.current) return;
      setError(getApiError(err).message);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  function handleToggle() {
    if (!open) refresh();
    setOpen((current) => !current);
  }

  async function handleMarkOne(notification) {
    if (notification.readAt || markingId) return;
    setMarkingId(notification.id);
    try {
      const updated = await markNotificationRead(notification.id);
      if (!mountedRef.current) return;
      setItems((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, readAt: updated.readAt } : item,
        ),
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    } catch (err) {
      if (mountedRef.current) toast.error(getApiError(err).message);
    } finally {
      if (mountedRef.current) setMarkingId(null);
    }
  }

  async function handleMarkAll() {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      if (!mountedRef.current) return;
      const now = new Date().toISOString();
      setItems((current) =>
        current.map((item) => (item.readAt ? item : { ...item, readAt: now })),
      );
      setUnreadCount(0);
    } catch (err) {
      if (mountedRef.current) toast.error(getApiError(err).message);
    } finally {
      if (mountedRef.current) setMarkingAll(false);
    }
  }

  function handleRetry() {
    setLoading(true);
    setError('');
    refresh();
  }

  const ariaLabel =
    unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications';

  return (
    <div className="notification-menu" ref={containerRef}>
      <button
        type="button"
        ref={buttonRef}
        className="notification-bell"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={handleToggle}
      >
        <Icon name="bell" size={20} />
        {unreadCount > 0 ? (
          <span className="notification-bell__badge" aria-hidden="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <section className="notification-panel" id="notification-panel" aria-label="Notifications">
          <header className="notification-panel__header">
            <h2 className="notification-panel__title">Notifications</h2>
            <button
              type="button"
              className="btn btn--text btn--brand"
              onClick={handleMarkAll}
              disabled={unreadCount === 0 || markingAll}
            >
              {markingAll ? 'Marking…' : 'Mark all read'}
            </button>
          </header>

          <div className="notification-panel__body">
            {loading && items.length === 0 ? (
              <div className="notification-panel__skeleton" aria-hidden="true">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="notification-panel__skeleton-row">
                    <Skeleton width={8} height={8} radius={4} />
                    <div className="notification-panel__skeleton-lines">
                      <Skeleton width="80%" height={14} />
                      <Skeleton width="45%" height={11} />
                    </div>
                  </div>
                ))}
              </div>
            ) : error && items.length === 0 ? (
              <div className="notification-panel__state" role="alert">
                <p>Couldn&apos;t load notifications.</p>
                <button type="button" className="btn btn--text btn--brand" onClick={handleRetry}>
                  Try again
                </button>
              </div>
            ) : items.length === 0 ? (
              <p className="notification-panel__empty">You&apos;re all caught up.</p>
            ) : (
              <ul className="notification-list">
                {items.map((notification) => {
                  const isUnread = !notification.readAt;
                  return (
                    <li
                      key={notification.id}
                      className={`notification-item${isUnread ? '' : ' notification-item--read'}`}
                    >
                      <span className="notification-item__dot" aria-hidden="true" />
                      <div className="notification-item__body">
                        <p className="notification-item__message">{notification.message}</p>
                        <p className="notification-item__meta">
                          Due {formatDateOnly(notification.dueDate)}
                        </p>
                      </div>
                      {isUnread ? (
                        <button
                          type="button"
                          className="btn btn--text btn--brand notification-item__action"
                          aria-label={`Mark "${notification.message}" as read`}
                          onClick={() => handleMarkOne(notification)}
                          disabled={markingId === notification.id}
                        >
                          {markingId === notification.id ? 'Marking…' : 'Mark read'}
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <p className="notification-panel__footer">
            Alerts refresh daily and whenever you open Duely.
          </p>
        </section>
      ) : null}
    </div>
  );
}
