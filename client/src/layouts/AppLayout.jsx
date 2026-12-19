import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { initials } from '../utils/format';
import Brand from '../components/Brand';
import Icon from '../components/Icon';
import NotificationBell from '../components/NotificationBell';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/subscriptions', label: 'Subscriptions', icon: 'subscriptions' },
  { to: '/budgets', label: 'Budgets', icon: 'wallet' },
  { to: '/import-export', label: 'Import & Export', icon: 'upload' },
];

function navLinkClass({ isActive }) {
  return `nav-link${isActive ? ' active' : ''}`;
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const headerRef = useRef(null);
  const userMenuRef = useRef(null);
  const userTriggerRef = useRef(null);
  const mobileButtonRef = useRef(null);

  useEffect(() => {
    setUserMenuOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!userMenuOpen) return undefined;

    function handlePointerDown(event) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setUserMenuOpen(false);
        userTriggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [userMenuOpen]);

  useEffect(() => {
    if (!mobileOpen) return undefined;

    function handlePointerDown(event) {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setMobileOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        mobileButtonRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

  function handleLogout() {
    setUserMenuOpen(false);
    setMobileOpen(false);
    logout();
    navigate('/login', { replace: true });
  }

  const displayInitials = initials(user?.name);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>

      <header className="navbar" ref={headerRef}>
        <div className="navbar__inner">
          <Link to="/dashboard" className="brand-link" aria-label="Duely — Dashboard">
            <Brand />
          </Link>

          <nav className="navbar__links" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                <Icon name={item.icon} size={18} />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="navbar__actions">
            <NotificationBell />

            <div className="user-menu" ref={userMenuRef}>
              <button
                type="button"
                ref={userTriggerRef}
                className="user-menu__trigger"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                aria-controls="user-menu-panel"
                onClick={() => setUserMenuOpen((open) => !open)}
              >
                <span className="avatar" aria-hidden="true">
                  {displayInitials}
                </span>
                <span className="user-menu__name">{user?.name}</span>
                <Icon name="chevron-down" size={15} />
              </button>

              {userMenuOpen ? (
                <div
                  className="menu-panel"
                  id="user-menu-panel"
                  role="menu"
                  aria-label="Account"
                >
                  <div className="menu-panel__header">
                    <div className="menu-panel__name">{user?.name}</div>
                    <div className="menu-panel__email">{user?.email}</div>
                  </div>
                  <Link
                    to="/settings"
                    className="menu-item"
                    role="menuitem"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <Icon name="settings" size={17} />
                    Settings
                  </Link>
                  <button
                    type="button"
                    className="menu-item menu-item--danger"
                    role="menuitem"
                    onClick={handleLogout}
                  >
                    <Icon name="logout" size={17} />
                    Log out
                  </button>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              ref={mobileButtonRef}
              className="btn btn--icon btn--ghost navbar__menu-btn"
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileOpen((open) => !open)}
            >
              <Icon name={mobileOpen ? 'close' : 'menu'} size={20} />
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <nav className="navbar__mobile" id="mobile-navigation" aria-label="Mobile">
            <div className="mobile-nav__links">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  <Icon name={item.icon} size={18} />
                  {item.label}
                </NavLink>
              ))}
            </div>
            <div className="mobile-nav__divider" />
            <div className="mobile-nav__account">
              <span className="avatar" aria-hidden="true">
                {displayInitials}
              </span>
              <div>
                <div className="mobile-nav__account-name">{user?.name}</div>
                <div className="mobile-nav__account-email">{user?.email}</div>
              </div>
            </div>
            <div className="mobile-nav__footer">
              <NavLink
                to="/settings"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                <Icon name="settings" size={18} />
                Settings
              </NavLink>
              <button type="button" className="menu-item menu-item--danger" onClick={handleLogout}>
                <Icon name="logout" size={17} />
                Log out
              </button>
            </div>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="page" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
