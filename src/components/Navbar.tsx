import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Menu, RefreshCw, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getHomePathForRole } from './ProtectedRoute';

export default function Navbar() {
  const {
    user,
    logout,
    notifications,
    unreadCount,
    fetchNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = useAuth();
  const navigate = useNavigate();
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleToggleNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      setRefreshing(true);
      await fetchNotifications();
      setRefreshing(false);
    }
  };

  const handleRefreshNotifications = async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  };

  const handleLogout = () => {
    setNotifOpen(false);
    setMobileOpen(false);
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <Link
          to={user ? getHomePathForRole(user.role) : '/'}
          className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-emerald-700 transition-colors"
        >
          Sahulat
        </Link>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {!user && (
            <>
              <Link to="/#services" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Services
              </Link>
              <Link to="/#providers" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Verified Pros
              </Link>
              <Link to="/login" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Sign In
              </Link>
            </>
          )}
          {user?.role === 'Customer' && (
            <>
              <Link to="/customer" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Dashboard
              </Link>
              <Link to="/#services" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Catalog
              </Link>
            </>
          )}
          {user?.role === 'Provider' && (
            <>
              <Link to="/provider" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Job Dispatch
              </Link>
              <Link to="/provider/apply" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Verification
              </Link>
            </>
          )}
          {user?.role === 'Admin' && (
            <>
              <Link to="/admin" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Admin Console
              </Link>
              <Link to="/#services" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Marketplace
              </Link>
            </>
          )}
        </nav>

        {/* Zone 3: Primary action + real notification bell when authenticated */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  aria-label="Open notifications"
                  className="relative p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-emerald-600"
                >
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-white text-[10px] font-mono tabular-nums font-semibold flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
                      <span className="text-xs font-semibold text-slate-900">
                        Notifications ({unreadCount} unread)
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleRefreshNotifications}
                          className="p-1 text-slate-500 hover:text-slate-900 rounded"
                          title="Refresh notifications"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                          >
                            <CheckCheck className="w-3.5 h-3.5" />
                            <span>Mark all read</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-6 text-xs text-slate-500 text-center">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              if (!n.isRead) markNotificationRead(n.id);
                            }}
                            className={`w-full text-left px-4 py-3 text-xs transition-colors hover:bg-slate-50 ${
                              n.isRead ? 'bg-white text-slate-600' : 'bg-emerald-50/50 text-slate-900 font-medium'
                            }`}
                          >
                            <p className="leading-relaxed">{n.message}</p>
                            <span className="mt-1 block font-mono tabular-nums text-[11px] text-slate-400">
                              {new Date(n.createdAt).toLocaleString()} {!n.isRead ? '· Unread' : ''}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="hidden sm:inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            </>
          ) : (
            <Link
              to="/register"
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-2 text-sm font-medium text-slate-700">
          {!user ? (
            <>
              <Link to="/" onClick={() => setMobileOpen(false)} className="py-1.5">
                Services
              </Link>
              <Link to="/login" onClick={() => setMobileOpen(false)} className="py-1.5">
                Sign In
              </Link>
              <Link to="/register" onClick={() => setMobileOpen(false)} className="py-1.5 text-emerald-700 font-semibold">
                Create Account
              </Link>
            </>
          ) : (
            <>
              <Link
                to={getHomePathForRole(user.role)}
                onClick={() => setMobileOpen(false)}
                className="py-1.5"
              >
                {user.role} Dashboard
              </Link>
              {user.role === 'Provider' && (
                <Link to="/provider/apply" onClick={() => setMobileOpen(false)} className="py-1.5">
                  Verification Upload
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                className="py-1.5 text-left text-rose-700 font-semibold"
              >
                Sign Out ({user.name})
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}
