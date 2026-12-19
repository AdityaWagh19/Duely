import Icon from './Icon';

/**
 * Phase 3 placeholder for the navbar bell. Replaced by the live
 * notifications dropdown in Phase 4.
 */
export default function NotificationBell() {
  return (
    <span className="notification-bell" aria-hidden="true">
      <Icon name="bell" size={20} />
    </span>
  );
}
