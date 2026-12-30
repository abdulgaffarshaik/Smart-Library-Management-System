import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarClock,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';

// Main authenticated workspace shell with role-based sidebar, notifications, and theme toggle
export default function WorkspaceLayout() {
  const { user, summary, theme, toggleTheme, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const notifRef = useRef(null);

  const isStaff = ['admin', 'librarian'].includes(user?.role);

  useEffect(() => {
    const onOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const loadNotifications = async () => {
    try {
      const data = await apiRequest('/auth/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore
    }
  };

  const handleToggleNotif = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      await loadNotifications();
      apiRequest('/auth/notifications/read', { method: 'PATCH' }).catch(() => {});
    }
  };

  const navItems = [
    { to: '/app', end: true, label: 'Overview', icon: LayoutDashboard },
    { to: '/app/catalog', label: 'Book Catalog', icon: BookOpen },
    ...(isStaff ? [{ to: '/app/desk', label: 'Issue & Return', icon: RefreshCw }] : []),
    { to: '/app/reservations', label: 'Reservations & Renewals', icon: CalendarClock },
    { to: '/app/fines', label: 'Fines & Razorpay', icon: CreditCard },
    { to: '/app/digital', label: 'Digital Library & History', icon: FileText },
    ...(isStaff ? [{ to: '/app/reports', label: 'Reports & Analytics', icon: BarChart3 }] : []),
    {
      to: '/app/admin',
      label: user?.role === 'admin' ? 'Admin & Profile' : 'Profile & Settings',
      icon: user?.role === 'admin' ? ShieldCheck : User,
    },
  ];

  return (
    <div className="sd-shell">
      {mobileOpen && (
        <div className="sd-sidebar-backdrop" onClick={() => setMobileOpen(false)} />
      )}

      <aside className={`sd-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="sd-sidebar-top">
          <div className="sd-brand">
            <span className="sd-brand-icon">
              <BookOpen size={17} />
            </span>
            <span>ShelfDesk</span>
          </div>
          <button
            type="button"
            className="sd-icon-btn sd-mobile-close"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sd-sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `sd-nav-link ${isActive ? 'is-active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sd-sidebar-footer">
          <div className="sd-user-chip">
            <div className="sd-avatar">{(user?.name || 'U')[0].toUpperCase()}</div>
            <div className="sd-user-meta">
              <strong>{user?.name}</strong>
              <span>
                {user?.role} · {user?.member_code || 'Member'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="sd-btn sd-btn-ghost sd-btn-block"
            onClick={async () => {
              await logout();
              navigate('/auth');
            }}
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="sd-main-area">
        <header className="sd-topbar">
          <div className="sd-topbar-left">
            <button
              type="button"
              className="sd-icon-btn sd-mobile-menu"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <span className="sd-role-badge">{user?.role || 'member'} view</span>
          </div>

          <div className="sd-topbar-right">
            {isStaff && (
              <button
                type="button"
                className="sd-btn sd-btn-outline sd-btn-sm"
                onClick={() => navigate('/app/desk?scan=1')}
              >
                <QrCode size={15} />
                <span>Scan QR / Barcode</span>
              </button>
            )}

            <button
              type="button"
              className="sd-icon-btn"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <div className="sd-notif-wrap" ref={notifRef}>
              <button
                type="button"
                className="sd-icon-btn"
                onClick={handleToggleNotif}
                aria-label="Notifications"
              >
                <Bell size={17} />
                {summary.unreadNotifications > 0 && (
                  <span className="sd-notif-dot">{summary.unreadNotifications}</span>
                )}
              </button>

              {notifOpen && (
                <div className="sd-notif-popover">
                  <div className="sd-notif-head">
                    <strong>Notifications &amp; Reminders</strong>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="sd-muted sd-notif-empty">No notifications yet.</p>
                  ) : (
                    <ul className="sd-notif-list">
                      {notifications.map((n) => (
                        <li key={n.id} className="sd-notif-item">
                          <strong>{n.title}</strong>
                          <p>{n.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="sd-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
