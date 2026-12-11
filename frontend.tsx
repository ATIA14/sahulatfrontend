import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Hammer,
  KeyRound,
  LogIn,
  MapPin,
  Menu,
  Paintbrush,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  Wallet,
  Wind,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import axios from 'axios';
import { v4 as uuidv4 } from 'uuid';
import './index.css';

type UserRole = 'Customer' | 'Provider' | 'Admin';

type BookingStatus =
  | 'Requested'
  | 'Accepted'
  | 'On the way'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled';

interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  area: string;
  phone: string;
  walletBalance: number;
  isVerified: boolean;
  verificationStatus: 'none' | 'pending' | 'approved' | 'rejected';
  specialty: string;
  experienceYears: number;
  documentOriginalName: string;
  rejectionReason: string;
  createdAt: string;
  hasDocument?: boolean;
}

interface ServiceItem {
  id: string;
  title: string;
  category: string;
  description: string;
  basePrice: number;
  durationMinutes: number;
  imageUrl: string;
}

interface StatusHistoryEntry {
  id: string;
  bookingId: string;
  status: BookingStatus;
  updatedBy: string;
  updatedByName: string;
  updatedByRole: UserRole;
  timestamp: string;
  note: string;
}

interface Booking {
  id: string;
  trackingNumber: string;
  trackingSeq: number;
  customerId: string;
  customerName?: string;
  customerPhone?: string;
  providerId: string | null;
  providerName?: string | null;
  providerVerified?: number | boolean | null;
  serviceId: string;
  category: string;
  serviceTitle: string;
  area: string;
  address: string;
  scheduledAt: string;
  notes: string;
  amount: number;
  paymentStatus: 'unpaid' | 'paid';
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

interface Transaction {
  id: string;
  idempotencyKey: string;
  bookingId: string | null;
  userId: string;
  userName?: string;
  trackingNumber?: string;
  amount: number;
  type: 'payment' | 'topup';
  status: string;
  receiptNumber: string;
  createdAt: string;
}

interface NotificationItem {
  id: string;
  userId: string;
  bookingId: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
}

interface VerifiedProvider {
  id: string;
  name: string;
  area: string;
  specialty: string;
  experienceYears: number;
  isVerified: number;
  verificationStatus: string;
}

interface AdminAnalytics {
  totals: {
    totalBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    activeBookings: number;
    paidRevenue: number;
    projectedRevenue: number;
    customerCount: number;
  };
  byStatus: Array<{ status: string; count: number }>;
  byCategory: Array<{ category: string; count: number; revenue: number }>;
  byArea: Array<{ area: string; count: number; revenue: number }>;
  providerStats: {
    total: number;
    verified: number;
    pending: number;
    rejected: number;
  };
}

const TOKEN_STORAGE_KEY = 'sahulat_auth_token';

function readStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let inMemoryToken: string | null = readStoredToken();

function setAuthToken(token: string | null): void {
  inMemoryToken = token;
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures (private mode / blocked storage).
  }
}

function getAuthToken(): string | null {
  return inMemoryToken;
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  const axiosError = err as {
    response?: { data?: { message?: string } };
    request?: unknown;
    message?: string;
  };
  const serverMessage = axiosError.response?.data?.message;
  if (serverMessage) return serverMessage;
  if (axiosError.request) {
    return 'Server se connection nahi ban pa raha. Check karein ke backend chal raha hai aur VITE_API_URL sahi set hai.';
  }
  return fallback;
}

/**
 * Backend API base URL.
 *
 * - Local/dev (default): "/api" so the Express server proxy/Vite handles it.
 * - Production: set VITE_API_URL to the deployed backend origin, e.g.
 *   "https://sahulat-api.onrender.com". "/api" is appended automatically
 *   unless the value already ends with "/api".
 */
function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (!configured) return '/api';

  const withoutTrailingSlash = configured.replace(/\/+$/, '');
  return withoutTrailingSlash.endsWith('/api')
    ? withoutTrailingSlash
    : `${withoutTrailingSlash}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    config.headers.Authorization = `Bearer ${inMemoryToken}`;
  }
  return config;
});



/**
 * Resolves a root-relative public asset (for example the service images stored
 * as "/src/assets/images/...") against Vite's configured base path.
 *
 * This keeps images working both at "/" (local/Vercel) and under a sub-path
 * such as GitHub Pages' "/sahulatfrontend/".
 */
function assetUrl(path: string): string {
  if (!path || !path.startsWith('/')) {
    return path;
  }

  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  return `${base}${path}`;
}

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  area: string;
  phone?: string;
  adminInviteCode?: string;
}

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateWalletBalance: (balance: number) => void;
  fetchNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => getAuthToken());
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()));
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const { data } = await api.get<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/notifications'
      );
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Silently ignore transient polling errors
    }
  }, [token]);

  useEffect(() => {
    const savedToken = getAuthToken();
    if (!savedToken) return;

    let active = true;
    setLoading(true);
    api
      .get<{ user: User }>('/auth/me')
      .then(({ data }) => {
        if (active) setUser(data.user);
      })
      .catch(() => {
        setAuthToken(null);
        if (active) {
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    fetchNotifications();
    const interval = window.setInterval(async () => {
      try {
        const { data } = await api.get<{ unreadCount: number }>('/notifications/unread-count');
        setUnreadCount(data.unreadCount);
      } catch {
        // Ignore transient polling error
      }
    }, 15000);

    return () => window.clearInterval(interval);
  }, [token, fetchNotifications]);

  const login = async (email: string, password: string): Promise<User> => {
    setLoading(true);
    try {
      const { data } = await api.post<{ token: string; user: User }>('/auth/login', {
        email,
        password,
      });
      setAuthToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const register = async (payload: RegisterPayload): Promise<User> => {
    setLoading(true);
    try {
      const { data } = await api.post<{ token: string; user: User }>('/auth/register', payload);
      setAuthToken(data.token);
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
  };

  const refreshUser = useCallback(async () => {
    if (!token) return;
    const { data } = await api.get<{ user: User }>('/auth/me');
    setUser(data.user);
  }, [token]);

  const updateWalletBalance = (balance: number) => {
    setUser((prev) => (prev ? { ...prev, walletBalance: balance } : prev));
  };

  const markNotificationRead = async (id: string) => {
    const { data } = await api.patch<{ unreadCount: number }>(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount(data.unreadCount);
  };

  const markAllNotificationsRead = async () => {
    await api.patch('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        notifications,
        unreadCount,
        login,
        register,
        logout,
        refreshUser,
        updateWalletBalance,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'Admin':
      return '/admin';
    case 'Provider':
      return '/provider';
    default:
      return '/customer';
  }
}

function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading && !user) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-sm text-slate-500">
        Restoring your session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}

function VerifiedBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0"
      title="Admin-verified Sahulat professional"
    >
      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
      <span>{compact ? 'Verified' : 'Verified Pro'}</span>
    </span>
  );
}

interface ServiceArtworkProps {
  imageUrl?: string;
  category: string;
  title: string;
  className?: string;
}

function getCategoryIcon(category: string) {
  switch (category) {
    case 'Electrical':
      return Zap;
    case 'HVAC & Cooling':
      return Wind;
    case 'Plumbing':
      return Wrench;
    case 'Carpentry':
      return Hammer;
    case 'Deep Cleaning':
      return Sparkles;
    case 'Painting':
      return Paintbrush;
    default:
      return Wrench;
  }
}

function ServiceArtwork({
  imageUrl,
  category,
  title,
  className = 'w-full aspect-[4/3]',
}: ServiceArtworkProps) {
  const [imgError, setImgError] = useState(false);
  const Icon = getCategoryIcon(category);

  if (imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={assetUrl(imageUrl)}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const isIndigo = category === 'Deep Cleaning' || category === 'Painting';
  return (
    <div
      className={`relative overflow-hidden flex flex-col items-center justify-center border-b border-slate-200 ${
        isIndigo
          ? 'bg-gradient-to-br from-indigo-50 via-white to-slate-50 text-indigo-700'
          : 'bg-gradient-to-br from-emerald-50 via-white to-slate-50 text-emerald-700'
      } ${className}`}
    >
      <svg
        className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
        viewBox="0 0 400 300"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${category.replace(/\s+/g, '-')}`} width="24" height="24" patternUnits="userSpaceOnUse">
            <path d="M 24 0 L 0 0 0 24" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="400" height="300" fill={`url(#grid-${category.replace(/\s+/g, '-')})`} />
        <circle cx="320" cy="60" r="72" stroke="currentColor" strokeOpacity="0.14" strokeWidth="1.5" />
        <circle cx="80" cy="240" r="48" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1.5" />
      </svg>
      <div className="relative z-10 flex flex-col items-center gap-2 px-4 text-center">
        <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-xs">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>
        <span className="text-xs font-medium text-slate-600">{category}</span>
      </div>
    </div>
  );
}

const STEPS: BookingStatus[] = [
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
];

interface StatusTimelineProps {
  currentStatus: BookingStatus;
  history: StatusHistoryEntry[];
  compact?: boolean;
}

function StatusTimeline({
  currentStatus,
  history,
  compact = false,
}: StatusTimelineProps) {
  const isCancelled = currentStatus === 'Cancelled';
  const currentIndex = STEPS.indexOf(currentStatus);
  const progressPercent = isCancelled
    ? 100
    : currentIndex <= 0
    ? 10
    : Math.round((currentIndex / (STEPS.length - 1)) * 100);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
          <span className="font-medium text-slate-800">
            Progress: {currentStatus}
          </span>
          <span className="font-mono tabular-nums text-slate-500">
            {isCancelled ? 'Terminated' : `${progressPercent}%`}
          </span>
        </div>

        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-500 ease-out rounded-full ${
              isCancelled ? 'bg-rose-600' : 'bg-emerald-600'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {!isCancelled ? (
          <div className="mt-3 grid grid-cols-5 gap-2">
            {STEPS.map((step, idx) => {
              const reached = idx <= currentIndex;
              const isCurrent = idx === currentIndex;
              return (
                <div key={step} className="flex flex-col items-start gap-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                        reached
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-500'
                      }`}
                    >
                      {reached ? <Check className="w-2.5 h-2.5" /> : idx + 1}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        isCurrent
                          ? 'font-semibold text-slate-900'
                          : reached
                          ? 'font-medium text-slate-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {step}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-rose-700">
            <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Booking cancelled. No further dispatch transitions will occur.</span>
          </div>
        )}
      </div>

      {!compact && history.length > 0 && (
        <div className="pt-3 border-t border-slate-200">
          <h4 className="text-xs font-semibold text-slate-700 mb-2.5">
            Immutable Status History
          </h4>
          <ol className="space-y-2">
            {history.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
              >
                <div className="flex items-center gap-2 text-slate-800">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="font-semibold">{entry.status}</span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="text-slate-600">
                    {entry.updatedByName} ({entry.updatedByRole})
                  </span>
                  {entry.note && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="text-slate-500">{entry.note}</span>
                    </>
                  )}
                </div>
                <time className="font-mono tabular-nums text-slate-500 text-[11px]">
                  {new Date(entry.timestamp).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

function Navbar() {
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

function Landing() {
  const { user } = useAuth();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [providers, setProviders] = useState<VerifiedProvider[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [svcRes, provRes] = await Promise.all([
          api.get<{ services: ServiceItem[]; areas: string[] }>('/bookings/services'),
          api.get<{ providers: VerifiedProvider[] }>('/providers/verified'),
        ]);
        if (!active) return;
        setServices(svcRes.data.services);
        setAreas(svcRes.data.areas);
        setProviders(provRes.data.providers);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const categories = ['All', ...Array.from(new Set(services.map((s) => s.category)))];
  const filteredServices =
    selectedCategory === 'All'
      ? services
      : services.filter((s) => s.category === selectedCategory);

  return (
    <div className="animate-page-enter">
      {/* Hero Split */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-emerald-700 tracking-wide mb-3">
                Verified Home & Technical Dispatch
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.1] [text-wrap:balance]">
                Reliable home services with verified professionals and live tracking.
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Book vetted electricians, HVAC technicians, plumbers, and home specialists across {areas.length || 6} city zones. Every job carries an immutable status trail and idempotent wallet receipt.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={user ? getHomePathForRole(user.role) : '/register'}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{user ? 'Open My Dashboard' : 'Book a Service'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
                {!user && (
                  <Link
                    to="/login"
                    className="inline-flex items-center px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </Link>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Document-verified pros</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-indigo-600" aria-hidden="true" />
                  <span>Idempotent wallet payments</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                  <span>Immutable status log</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src={assetUrl('/src/assets/images/hero_home_technician_1796621841263.jpg')}
                  alt="Verified Sahulat technician inspecting a modern residential circuit panel"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-Column Trust Strip below hero split */}
          <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">SH-2026</p>
              <p className="mt-1 text-xs text-slate-600">Sequential job tracking per request</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">{services.length || 6} Core Trades</p>
              <p className="mt-1 text-xs text-slate-600">Electrical, HVAC, Plumbing, Carpentry & more</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">100% Verified</p>
              <p className="mt-1 text-xs text-slate-600">Admin-reviewed CNIC & trade licenses</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-2xl font-bold text-slate-900">Zero Double-Charge</p>
              <p className="mt-1 text-xs text-slate-600">UUID idempotency keys on every transaction</p>
            </div>
          </div>
        </div>
      </section>

      {/* Service Catalog */}
      <section id="services" className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Service Catalog
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Transparent upfront pricing across all supported city neighborhoods.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="aspect-[4/3] skeleton-line" />
                <div className="p-5 space-y-3">
                  <div className="h-4 w-2/3 rounded skeleton-line" />
                  <div className="h-3 w-full rounded skeleton-line" />
                  <div className="h-9 w-full rounded skeleton-line" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredServices.map((svc) => (
              <article
                key={svc.id}
                className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-slate-300 transition-colors"
              >
                <div>
                  <ServiceArtwork
                    imageUrl={svc.imageUrl}
                    category={svc.category}
                    title={svc.title}
                  />
                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 mb-1.5">
                      <span>{svc.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{svc.durationMinutes} min</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-slate-900">
                      {svc.title}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {svc.description}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-xs text-slate-500 block">Starting rate</span>
                    <span className="font-mono tabular-nums text-base font-bold text-slate-900">
                      PKR {svc.basePrice.toLocaleString()}
                    </span>
                  </div>
                  <Link
                    to={user ? getHomePathForRole(user.role) : '/register'}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    Book Now
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Verified Providers Roster */}
      <section id="providers" className="bg-white border-t border-slate-200">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-slate-900">
                Admin-Verified Specialists
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Every provider below has passed document review and carries an active Verified badge.
              </p>
            </div>
            <Link
              to="/register"
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 whitespace-nowrap"
            >
              Join as a Service Provider →
            </Link>
          </div>

          {providers.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-8 bg-slate-50 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-slate-900">
                No verified providers are listed yet.
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Register a Provider account, upload a verification document, and approve it from the Admin console to display verified specialists here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {providers.map((prov) => (
                <div
                  key={prov.id}
                  className="p-4 border border-slate-200 rounded-xl bg-white flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-slate-900">
                        {prov.name}
                      </h3>
                      <VerifiedBadge compact />
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {prov.specialty} · {prov.experienceYears} yrs exp
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{prov.area}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Login() {
  const { login, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const user = await login(email, password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from || getHomePathForRole(user.role), { replace: true });
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Sign in failed. Please check your credentials.'));
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16 animate-page-enter">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Sign in to Sahulat
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Access your Customer, Provider, or Admin workspace.
        </p>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{loading ? 'Signing in...' : 'Sign In'}</span>
          </button>
        </form>

        <p className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-600 text-center">
          New to Sahulat?{' '}
          <Link to="/register" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

const AREAS = [
  'Gulberg III',
  'DHA Phase 5',
  'Model Town',
  'Johar Town',
  'Bahria Town',
  'Clifton Block 4',
];

function Register() {
  const { register, loading } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>('Customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState(AREAS[0]);
  const [adminInviteCode, setAdminInviteCode] = useState('');
  const [adminStatus, setAdminStatus] = useState<{
    inviteCodeConfigured: boolean;
    adminClaimed: boolean;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (role !== 'Admin') return;
    api
      .get<{ inviteCodeConfigured: boolean; adminClaimed: boolean }>('/auth/admin-bootstrap-status')
      .then((res) => setAdminStatus(res.data))
      .catch(() => setAdminStatus(null));
  }, [role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const user = await register({
        name,
        email,
        password,
        role,
        area,
        phone,
        adminInviteCode: role === 'Admin' ? adminInviteCode : undefined,
      });
      if (user.role === 'Provider') {
        navigate('/provider/apply', { replace: true });
      } else {
        navigate(getHomePathForRole(user.role), { replace: true });
      }
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Registration failed. Please review your details.'));
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-10 sm:py-14 animate-page-enter">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Create a Sahulat account
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Choose your role to get started immediately.
        </p>

        {/* Role Selector */}
        <div className="mt-5 grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
          {(['Customer', 'Provider', 'Admin'] as UserRole[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRole(r);
                setError('');
              }}
              className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                role === r
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ayesha Khan"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="reg-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Neighborhood Zone
              </label>
              <select
                id="reg-area"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {role === 'Admin' && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
              {adminStatus?.inviteCodeConfigured ? (
                <div>
                  <label
                    htmlFor="reg-invite"
                    className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                    <span>Admin Invite Code</span>
                  </label>
                  <input
                    id="reg-invite"
                    type="password"
                    required
                    value={adminInviteCode}
                    onChange={(e) => setAdminInviteCode(e.target.value)}
                    placeholder="Enter ADMIN_INVITE_CODE"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              ) : adminStatus && !adminStatus.adminClaimed ? (
                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong>First-Run Admin Setup:</strong> No Admin account has been claimed yet. Creating this account claims initial Admin access; configure <code className="font-mono text-[11px] bg-slate-200 px-1 py-0.5 rounded">ADMIN_INVITE_CODE</code> in server Secrets to add additional Admins later.
                </p>
              ) : (
                <p className="text-xs text-amber-800 leading-relaxed">
                  An initial Admin account is already claimed. Set <code className="font-mono text-[11px] bg-amber-100 px-1 py-0.5 rounded">ADMIN_INVITE_CODE</code> in environment Secrets to register another Admin, or sign in with the existing Admin account.
                </p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            <span>
              {loading
                ? 'Creating account...'
                : role === 'Provider'
                ? 'Continue to Verification Upload'
                : `Create ${role} Account`}
            </span>
          </button>
        </form>

        <p className="mt-6 pt-5 border-t border-slate-200 text-xs text-slate-600 text-center">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-emerald-700 hover:text-emerald-800">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

const STATUS_FILTERS = [
  'All',
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

function CustomerDashboard() {
  const { user, updateWalletBalance, fetchNotifications } = useAuth();

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [providers, setProviders] = useState<VerifiedProvider[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Booking form state
  const [serviceId, setServiceId] = useState('');
  const [area, setArea] = useState(user?.area || 'Gulberg III');
  const [providerId, setProviderId] = useState('');
  const [address, setAddress] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const dt = new Date(Date.now() + 2 * 3600 * 1000);
    return dt.toISOString().slice(0, 16);
  });
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Filters & feedback
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Wallet top-up & idempotent payment keys per booking
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('5000');
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [payingBookingId, setPayingBookingId] = useState<string | null>(null);
  const paymentKeysRef = useRef<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    try {
      const [svcRes, provRes, bookRes, txRes] = await Promise.all([
        api.get<{ services: ServiceItem[]; areas: string[] }>('/bookings/services'),
        api.get<{ providers: VerifiedProvider[] }>('/providers/verified'),
        api.get<{ bookings: Booking[] }>('/bookings'),
        api.get<{ transactions: Transaction[] }>('/wallet/transactions'),
      ]);
      setServices(svcRes.data.services);
      setAreas(svcRes.data.areas);
      setProviders(provRes.data.providers);
      setBookings(bookRes.data.bookings);
      setTransactions(txRes.data.transactions);
      if (svcRes.data.services.length > 0 && !serviceId) {
        setServiceId(svcRes.data.services[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAll(), fetchNotifications()]);
    setRefreshing(false);
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const { data } = await api.post<{ booking: Booking }>('/bookings', {
        serviceId,
        area,
        providerId: providerId || undefined,
        address,
        scheduledAt,
        notes,
      });
      setBookings((prev) => [data.booking, ...prev]);
      setAddress('');
      setNotes('');
      setExpandedBookingId(data.booking.id);
      setFeedback({
        type: 'success',
        text: `Booking ${data.booking.trackingNumber} created. Pay using your Sahulat Wallet below.`,
      });
      await fetchNotifications();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not create booking.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setCreating(false);
    }
  };

  const handlePayWithWallet = async (booking: Booking) => {
    setFeedback(null);
    setPayingBookingId(booking.id);

    if (!paymentKeysRef.current[booking.id]) {
      paymentKeysRef.current[booking.id] = uuidv4();
    }
    const idempotencyKey = paymentKeysRef.current[booking.id];

    try {
      const { data } = await api.post<{
        idempotentReplay: boolean;
        walletBalance: number;
        transaction: Transaction;
      }>('/wallet/pay', {
        bookingId: booking.id,
        idempotencyKey,
      });

      updateWalletBalance(data.walletBalance);
      await Promise.all([loadAll(), fetchNotifications()]);
      setFeedback({
        type: 'success',
        text: data.idempotentReplay
          ? `Idempotent check: Receipt ${data.transaction.receiptNumber} already settled — no duplicate charge.`
          : `Payment confirmed for ${booking.trackingNumber}. Receipt ${data.transaction.receiptNumber} generated.`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Wallet payment failed.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setPayingBookingId(null);
    }
  };

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setTopUpBusy(true);
    try {
      const { data } = await api.post<{ walletBalance: number }>('/wallet/topup', {
        amount: Number(topUpAmount),
        idempotencyKey: uuidv4(),
      });
      updateWalletBalance(data.walletBalance);
      setTopUpOpen(false);
      await loadAll();
      setFeedback({
        type: 'success',
        text: `Added PKR ${Number(topUpAmount).toLocaleString()} to your simulated Sahulat Wallet.`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Top-up failed.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setFeedback(null);
    try {
      await api.patch(`/bookings/${bookingId}/status`, {
        status: 'Cancelled',
        note: 'Cancelled by customer',
      });
      await Promise.all([loadAll(), fetchNotifications()]);
      setFeedback({ type: 'success', text: 'Booking cancelled and recorded in history.' });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Unable to cancel booking.';
      setFeedback({ type: 'error', text: msg });
    }
  };

  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.trackingNumber.toLowerCase().includes(q) ||
      b.serviceTitle.toLowerCase().includes(q) ||
      b.area.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const activeCount = bookings.filter((b) => !['Completed', 'Cancelled'].includes(b.status)).length;
  const completedCount = bookings.filter((b) => b.status === 'Completed').length;
  const totalSpent = bookings
    .filter((b) => b.paymentStatus === 'paid')
    .reduce((sum, b) => sum + b.amount, 0);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Customer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user?.name} · {user?.area} · Book verified pros and track service progress
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setTopUpOpen(!topUpOpen)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Wallet Funds</span>
          </button>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Wallet Balance</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-700">
            PKR {(user?.walletBalance ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Active Bookings</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Completed Jobs</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {completedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Paid</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-indigo-700">
            PKR {totalSpent.toLocaleString()}
          </p>
        </div>
      </div>

      {topUpOpen && (
        <form
          onSubmit={handleTopUp}
          className="bg-white border border-indigo-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end gap-4"
        >
          <div className="flex-1">
            <label htmlFor="topup-amt" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Simulated Wallet Top-Up Amount (PKR 100 – 50,000)
            </label>
            <input
              id="topup-amt"
              type="number"
              min={100}
              max={50000}
              required
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={topUpBusy}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
            >
              {topUpBusy ? 'Processing...' : 'Confirm Top-Up'}
            </button>
            <button
              type="button"
              onClick={() => setTopUpOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Split: Booking Composer + Bookings Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: New Booking Form */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <span>Request a Service</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Generates an automatic tracking number and immutable timeline.
          </p>

          <form onSubmit={handleCreateBooking} className="mt-5 space-y-4">
            <div>
              <label htmlFor="bk-service" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Service
              </label>
              <select
                id="bk-service"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} — PKR {s.basePrice.toLocaleString()}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <div>
                <label htmlFor="bk-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Neighborhood Zone
                </label>
                <select
                  id="bk-area"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="bk-provider" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Verified Provider (Optional)
                </label>
                <select
                  id="bk-provider"
                  value={providerId}
                  onChange={(e) => setProviderId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Open Dispatch (First Verified Pro)</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.specialty} ({p.area})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="bk-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Street Address
              </label>
              <input
                id="bk-address"
                type="text"
                required
                minLength={5}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House 42-B, Street 7, Block K"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="bk-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Date & Time
              </label>
              <input
                id="bk-date"
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Issue Notes (Optional)
              </label>
              <textarea
                id="bk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Gate instructions or symptom details..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={creating || services.length === 0}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {creating ? 'Dispatching...' : 'Confirm Service Booking'}
            </button>
          </form>
        </section>

        {/* Right: Bookings List */}
        <section className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by tracking # (SH-2026-...) or service..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="h-4 w-1/3 rounded skeleton-line" />
                  <div className="h-3 w-2/3 rounded skeleton-line" />
                  <div className="h-2 w-full rounded skeleton-line" />
                </div>
              ))}
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">No bookings match this view</p>
              <p className="mt-1 text-xs text-slate-600">
                Use the Request a Service form to book your first home technician.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredBookings.map((booking) => {
                const isExpanded = expandedBookingId === booking.id;
                return (
                  <article
                    key={booking.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-semibold text-indigo-700">
                            {booking.trackingNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{booking.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{booking.area}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(booking.scheduledAt).toLocaleString()}
                          </span>
                        </div>

                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {booking.serviceTitle}
                        </h3>

                        <p className="mt-1 text-xs text-slate-600">
                          Address: {booking.address}
                          {booking.providerName && (
                            <>
                              {' · '}Provider: <strong className="text-slate-900">{booking.providerName}</strong>{' '}
                              {Boolean(booking.providerVerified) && <VerifiedBadge compact />}
                            </>
                          )}
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                          PKR {booking.amount.toLocaleString()}
                        </p>
                        <span
                          className={`text-xs font-semibold ${
                            booking.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {booking.paymentStatus === 'paid' ? 'Paid via Wallet' : 'Payment Pending'}
                        </span>
                      </div>
                    </div>

                    <StatusTimeline
                      currentStatus={booking.status}
                      history={booking.statusHistory}
                      compact={!isExpanded}
                    />

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedBookingId(isExpanded ? null : booking.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Hide Audit Log</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>View Audit Log ({booking.statusHistory.length})</span>
                          </>
                        )}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {booking.paymentStatus === 'unpaid' && booking.status !== 'Cancelled' && (
                          <button
                            type="button"
                            disabled={payingBookingId === booking.id}
                            onClick={() => handlePayWithWallet(booking)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                          >
                            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {payingBookingId === booking.id ? 'Processing...' : 'Pay with Wallet'}
                            </span>
                          </button>
                        )}

                        <Link
                          to={`/receipt/${booking.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                        >
                          <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Receipt</span>
                        </Link>

                        {['Requested', 'Accepted'].includes(booking.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(booking.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Wallet Transactions Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Wallet Ledger & Idempotency Records
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {transactions.length} entries
          </span>
        </div>

        {transactions.length === 0 ? (
          <p className="px-6 py-8 text-xs text-slate-500 text-center">
            No wallet transactions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Receipt #</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Booking</th>
                  <th className="py-3 px-4 font-semibold">Idempotency Key</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900">
                      {tx.receiptNumber}
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{tx.type}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-indigo-700">
                      {tx.trackingNumber || 'Wallet Top-up'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 truncate max-w-[180px]">
                      {tx.idempotencyKey}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono tabular-nums font-semibold text-right ${
                        tx.type === 'topup' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.type === 'topup' ? '+' : '-'}PKR {tx.amount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 text-right">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

const NEXT_STATUS: Partial<Record<BookingStatus, BookingStatus>> = {
  Accepted: 'On the way',
  'On the way': 'In Progress',
  'In Progress': 'Completed',
};

function ProviderDashboard() {
  const { user, refreshUser, fetchNotifications } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      const { data } = await api.get<{ bookings: Booking[] }>('/bookings');
      setBookings(data.bookings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshUser(), loadBookings(), fetchNotifications()]);
    setRefreshing(false);
  };

  const handleStatusChange = async (bookingId: string, nextStatus: BookingStatus) => {
    setFeedback(null);
    setUpdatingId(bookingId);
    try {
      const { data } = await api.patch<{ booking: Booking }>(`/bookings/${bookingId}/status`, {
        status: nextStatus,
      });
      await Promise.all([loadBookings(), fetchNotifications()]);
      setFeedback({
        type: 'success',
        text: `Booking ${data.booking.trackingNumber} updated to "${nextStatus}".`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not update booking status.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setUpdatingId(null);
    }
  };

  const openJobs = bookings.filter((b) => b.status === 'Requested' && !b.providerId);
  const myJobs = bookings.filter((b) => b.providerId === user?.id);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Provider Dispatch
            </h1>
            {user?.isVerified && <VerifiedBadge />}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {user?.name} · {user?.specialty || 'Trade Specialist'} · {user?.area}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/provider/apply"
            className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Verification Docs
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Verification Gate Banner */}
      {!user?.isVerified && (
        <div className="bg-white border border-amber-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {user?.verificationStatus === 'pending' ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                {user?.verificationStatus === 'pending'
                  ? 'Verification Pending Admin Review'
                  : user?.verificationStatus === 'rejected'
                  ? 'Verification Application Declined'
                  : 'Complete Verification to Accept Customer Bookings'}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {user?.verificationStatus === 'pending'
                  ? `Your document (${user.documentOriginalName}) is in the Admin review queue. Once approved, open customer requests will unlock automatically.`
                  : user?.verificationStatus === 'rejected'
                  ? user.rejectionReason || 'Please upload updated credentials for review.'
                  : 'Upload your CNIC or trade license to receive your Verified Pro badge.'}
              </p>
            </div>
          </div>

          <Link
            to="/provider/apply"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <span>{user?.verificationStatus === 'pending' ? 'Update Document' : 'Upload Documents'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Open Dispatch Pool */}
      {user?.isVerified && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Open Dispatch Requests ({openJobs.length})
            </h2>
            <span className="text-xs text-slate-500">Available for Verified Pros</span>
          </div>

          {openJobs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-600">
              No unassigned customer requests right now. Click Refresh to poll for new jobs.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {openJobs.map((job) => (
                <div
                  key={job.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-indigo-700">
                        {job.trackingNumber}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        PKR {job.amount.toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                      {job.serviceTitle}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {job.category} · {job.area} · {job.address}
                    </p>
                    <p className="mt-1 font-mono tabular-nums text-[11px] text-slate-500">
                      Scheduled: {new Date(job.scheduledAt).toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={updatingId === job.id}
                    onClick={() => handleStatusChange(job.id, 'Accepted')}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{updatingId === job.id ? 'Accepting...' : 'Accept Job'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* My Assigned Jobs */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Assigned Jobs ({myJobs.length})
        </h2>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="h-4 w-1/3 rounded skeleton-line" />
            <div className="h-3 w-full rounded skeleton-line" />
          </div>
        ) : myJobs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600">
            No assigned jobs yet. Accept an open request above or wait for direct customer dispatch.
          </div>
        ) : (
          <div className="space-y-4">
            {myJobs.map((job) => {
              const nextStep = NEXT_STATUS[job.status];
              return (
                <article
                  key={job.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-semibold text-indigo-700">
                          {job.trackingNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{job.area}</span>
                        <span aria-hidden="true">·</span>
                        <span>Customer: {job.customerName}</span>
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                        {job.serviceTitle}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        Address: {job.address}
                        {job.customerPhone ? ` · Phone: ${job.customerPhone}` : ''}
                      </p>
                      {job.notes && (
                        <p className="mt-1 text-xs text-slate-500">Note: {job.notes}</p>
                      )}
                    </div>

                    <div className="sm:text-right shrink-0">
                      <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                        PKR {job.amount.toLocaleString()}
                      </p>
                      <span
                        className={`text-xs font-semibold ${
                          job.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {job.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                      </span>
                    </div>
                  </div>

                  <StatusTimeline currentStatus={job.status} history={job.statusHistory} />

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <Link
                      to={`/receipt/${job.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View Receipt</span>
                    </Link>

                    <div className="flex flex-wrap items-center gap-2">
                      {job.status === 'Requested' && user?.isVerified && (
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleStatusChange(job.id, 'Accepted')}
                          className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Accept Assigned Job
                        </button>
                      )}

                      {nextStep && (
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleStatusChange(job.id, nextStep)}
                          className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {updatingId === job.id ? 'Updating...' : `Mark "${nextStep}"`}
                        </button>
                      )}

                      {['Requested', 'Accepted', 'On the way'].includes(job.status) && (
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleStatusChange(job.id, 'Cancelled')}
                          className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg hover:bg-rose-100"
                        >
                          Cancel Job
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

const SPECIALTIES = [
  'Electrical',
  'HVAC & Cooling',
  'Plumbing',
  'Carpentry',
  'Deep Cleaning',
  'Painting',
];


function ProviderApply() {
  const { user, refreshUser, fetchNotifications } = useAuth();
  const navigate = useNavigate();

  const [specialty, setSpecialty] = useState(user?.specialty || SPECIALTIES[0]);
  const [experienceYears, setExperienceYears] = useState(String(user?.experienceYears || 3));
  const [area, setArea] = useState(user?.area || AREAS[0]);
  const [phone, setPhone] = useState(user?.phone || '');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!file) {
      setError('Please select a CNIC, trade license, or certificate file (PDF/PNG/JPG/WEBP).');
      return;
    }

    const formData = new FormData();
    formData.append('specialty', specialty);
    formData.append('experienceYears', experienceYears);
    formData.append('area', area);
    formData.append('phone', phone);
    formData.append('document', file);

    setSubmitting(true);
    try {
      await api.post('/providers/apply', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      await fetchNotifications();
      setSuccess('Verification document uploaded successfully. An Admin will review your application shortly.');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Upload failed. Please verify the file type and size (max 5 MB).';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-10 animate-page-enter">
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Provider Verification Application
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload your trade license or government ID to unlock Verified Pro status.
          </p>
        </div>
        <Link
          to="/provider"
          className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
        >
          Back to Dispatch
        </Link>
      </div>

      {user?.verificationStatus === 'approved' && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-emerald-950">Verification Approved</span>
                <VerifiedBadge compact />
              </div>
              <p className="text-xs text-emerald-800 mt-0.5">
                You are active in customer dispatch and visible on the verified specialists roster.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('/provider')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap"
          >
            View Jobs
          </button>
        </div>
      )}

      {user?.verificationStatus === 'rejected' && (
        <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-rose-950">Previous submission was declined</p>
            <p className="text-xs text-rose-800 mt-0.5">
              {user.rejectionReason || 'Please upload a clearer copy of your credentials and resubmit.'}
            </p>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}
        {success && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prov-specialty" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Trade Specialty
              </label>
              <select
                id="prov-specialty"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prov-exp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Years of Experience
              </label>
              <input
                id="prov-exp"
                type="number"
                min={0}
                max={60}
                required
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prov-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Service Zone
              </label>
              <select
                id="prov-area"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prov-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contact Phone
              </label>
              <input
                id="prov-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 0000000"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prov-doc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Verification Document (PDF, PNG, JPG, WEBP · Max 5 MB)
            </label>
            <label
              htmlFor="prov-doc"
              className="mt-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-6 cursor-pointer hover:border-emerald-500 hover:bg-emerald-50/30 transition-colors"
            >
              <Upload className="w-6 h-6 text-slate-400 mb-2" aria-hidden="true" />
              <span className="text-sm font-medium text-slate-800">
                {file ? file.name : 'Choose a file to upload'}
              </span>
              <span className="mt-1 text-xs text-slate-500">
                {file
                  ? `${(file.size / 1024).toFixed(1)} KB ready`
                  : user?.documentOriginalName
                  ? `Current file on record: ${user.documentOriginalName}`
                  : 'National ID, Electrical/HVAC License, or Workshop Certificate'}
              </span>
              <input
                id="prov-doc"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="sr-only"
              />
            </label>
          </div>

          {user?.documentOriginalName && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <FileText className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>
                Latest uploaded document: <strong className="text-slate-900">{user.documentOriginalName}</strong> ({user.verificationStatus})
              </span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
          >
            {submitting ? 'Uploading document...' : 'Submit Verification Application'}
          </button>
        </form>
      </div>
    </div>
  );
}

function AdminDashboard() {
  const { fetchNotifications } = useAuth();

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [providers, setProviders] = useState<User[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [areaFilter, setAreaFilter] = useState('All');
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [docPreview, setDocPreview] = useState<{
    providerName: string;
    fileName: string;
    url: string;
    mime: string;
  } | null>(null);

  const loadAdminData = useCallback(async () => {
    try {
      const [anaRes, provRes, bookRes] = await Promise.all([
        api.get<{ analytics: AdminAnalytics }>('/admin/analytics'),
        api.get<{ providers: User[] }>('/providers/admin/list'),
        api.get<{ bookings: Booking[] }>('/bookings', {
          params: {
            status: statusFilter,
            category: categoryFilter,
            area: areaFilter,
            search,
          },
        }),
      ]);
      setAnalytics(anaRes.data.analytics);
      setProviders(provRes.data.providers);
      setBookings(bookRes.data.bookings);
    } finally {
      setLoading(false);
    }
  }, [areaFilter, categoryFilter, search, statusFilter]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAdminData(), fetchNotifications()]);
    setRefreshing(false);
  };

  const handleReviewProvider = async (providerId: string, decision: 'approved' | 'rejected') => {
    setFeedback(null);
    try {
      await api.patch(`/providers/admin/${providerId}/review`, {
        decision,
        reason: decision === 'rejected' ? rejectReasons[providerId] || '' : '',
      });
      await Promise.all([loadAdminData(), fetchNotifications()]);
      setFeedback({
        type: 'success',
        text: decision === 'approved' ? 'Provider verified and approved.' : 'Provider application rejected.',
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Review action failed.';
      setFeedback({ type: 'error', text: msg });
    }
  };

  const handleViewDocument = async (prov: User) => {
    try {
      const res = await api.get(`/providers/document/${prov.id}`, {
        responseType: 'blob',
      });
      const blob = res.data as Blob;
      const url = URL.createObjectURL(blob);
      setDocPreview({
        providerName: prov.name,
        fileName: prov.documentOriginalName,
        url,
        mime: blob.type || '',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Unable to load provider verification document.' });
    }
  };

  const closePreview = () => {
    if (docPreview?.url) {
      URL.revokeObjectURL(docPreview.url);
    }
    setDocPreview(null);
  };

  const totalMaxCategory = Math.max(
    1,
    ...(analytics?.byCategory.map((c) => c.count) || [1])
  );
  const totalMaxArea = Math.max(1, ...(analytics?.byArea.map((a) => a.count) || [1]));

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Admin Operations Console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform analytics, provider document verification, and booking oversight.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh Data</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 4-Column KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Bookings</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {analytics?.totals.totalBookings ?? 0}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Simulated Paid Revenue</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-700">
            PKR {(analytics?.totals.paidRevenue ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Active Dispatch Jobs</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-indigo-700">
            {analytics?.totals.activeBookings ?? 0}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Pending Provider Reviews</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-amber-700">
            {analytics?.providerStats.pending ?? 0}
          </p>
        </div>
      </div>

      {/* Analytics Breakdown: Status, Category, Area */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Bookings by Status</h2>
          {!analytics || analytics.byStatus.length === 0 ? (
            <p className="text-xs text-slate-500">No bookings recorded yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {analytics.byStatus.map((row) => (
                <li key={row.status} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{row.status}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Bookings by Category</h2>
          {!analytics || analytics.byCategory.length === 0 ? (
            <p className="text-xs text-slate-500">No category activity yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byCategory.map((row) => (
                <div key={row.category}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.category}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {row.count} · PKR {row.revenue.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${Math.round((row.count / totalMaxCategory) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Bookings by Area</h2>
          {!analytics || analytics.byArea.length === 0 ? (
            <p className="text-xs text-slate-500">No area metrics yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byArea.map((row) => (
                <div key={row.area}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.area}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {row.count} · PKR {row.revenue.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${Math.round((row.count / totalMaxArea) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Provider Verification Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Provider Verification Queue
            </h2>
            <p className="text-xs text-slate-500">
              Inspect submitted documents and approve or decline specialists.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-600">
            {providers.length} total providers
          </span>
        </div>

        {providers.length === 0 ? (
          <p className="px-6 py-8 text-xs text-slate-500 text-center">
            No providers have registered yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Provider</th>
                  <th className="py-3 px-4 font-semibold">Trade & Zone</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Document</th>
                  <th className="py-3 px-4 font-semibold text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {providers.map((prov) => (
                  <tr key={prov.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{prov.name}</span>
                        {prov.isVerified && <VerifiedBadge compact />}
                      </div>
                      <span className="text-slate-500">{prov.email}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {prov.specialty || 'Not set'} · {prov.area}
                    </td>
                    <td className="py-3.5 px-4 font-semibold capitalize">
                      <span
                        className={
                          prov.verificationStatus === 'approved'
                            ? 'text-emerald-700'
                            : prov.verificationStatus === 'pending'
                            ? 'text-amber-700'
                            : prov.verificationStatus === 'rejected'
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }
                      >
                        {prov.verificationStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {prov.documentOriginalName ? (
                        <button
                          type="button"
                          onClick={() => handleViewDocument(prov)}
                          className="inline-flex items-center gap-1 text-indigo-700 font-semibold hover:text-indigo-800"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="truncate max-w-[140px]">{prov.documentOriginalName}</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">None uploaded</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <input
                          type="text"
                          placeholder="Rejection note..."
                          value={rejectReasons[prov.id] || ''}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({ ...prev, [prov.id]: e.target.value }))
                          }
                          className="w-32 px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewProvider(prov.id, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewProvider(prov.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Searchable & Filterable Bookings Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            All Platform Bookings ({bookings.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SH-2026 or customer..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {['All', 'Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'].map(
                (st) => (
                  <option key={st} value={st}>
                    Status: {st}
                  </option>
                )
              )}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {['All', 'Electrical', 'HVAC & Cooling', 'Plumbing', 'Carpentry', 'Deep Cleaning', 'Painting'].map(
                (cat) => (
                  <option key={cat} value={cat}>
                    Category: {cat}
                  </option>
                )
              )}
            </select>

            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              aria-label="Filter by area"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {['All', 'Gulberg III', 'DHA Phase 5', 'Model Town', 'Johar Town', 'Bahria Town', 'Clifton Block 4'].map(
                (a) => (
                  <option key={a} value={a}>
                    Area: {a}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-4 w-full rounded skeleton-line" />
            <div className="h-4 w-full rounded skeleton-line" />
          </div>
        ) : bookings.length === 0 ? (
          <p className="px-6 py-8 text-xs text-slate-500 text-center">
            No bookings match the selected filters.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {bookings.map((b) => {
              const isExpanded = expandedBookingId === b.id;
              return (
                <div key={b.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-semibold text-indigo-700">
                          {b.trackingNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{b.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{b.area}</span>
                        <span aria-hidden="true">·</span>
                        <span>Customer: {b.customerName}</span>
                        {b.providerName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Pro: {b.providerName}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 font-display text-sm font-bold text-slate-900">
                        {b.serviceTitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                        PKR {b.amount.toLocaleString()}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {b.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedBookingId(isExpanded ? null : b.id)}
                        className="px-3 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100"
                      >
                        {isExpanded ? 'Hide History' : 'Timeline'}
                      </button>
                      <Link
                        to={`/receipt/${b.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 rounded hover:bg-indigo-100"
                      >
                        <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Receipt</span>
                      </Link>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-200">
                      <StatusTimeline currentStatus={b.status} history={b.statusHistory} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Document Preview Modal */}
      {docPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {docPreview.providerName} — Verification Document
                </h3>
                <p className="text-xs text-slate-500">{docPreview.fileName}</p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close document preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 max-h-[75vh] overflow-auto flex items-center justify-center">
              {docPreview.mime.includes('pdf') ? (
                <iframe
                  src={docPreview.url}
                  title={docPreview.fileName}
                  className="w-full h-[65vh] border border-slate-200 rounded"
                />
              ) : (
                <img
                  src={docPreview.url}
                  alt={docPreview.fileName}
                  className="max-w-full max-h-[65vh] rounded border border-slate-200 object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface ReceiptPayload {
  booking: Booking & {
    customerEmail?: string;
    providerSpecialty?: string;
  };
  transaction: Transaction | null;
}

function BookingReceipt() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { user } = useAuth();
  const [data, setData] = useState<ReceiptPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) return;
    api
      .get<{ receipt: ReceiptPayload }>(`/wallet/receipt/${bookingId}`)
      .then((res) => setData(res.data.receipt))
      .catch((err: unknown) => {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Receipt could not be loaded.';
        setError(msg);
      })
      .finally(() => setLoading(false));
  }, [bookingId]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="h-6 w-1/2 rounded skeleton-line" />
          <div className="h-4 w-full rounded skeleton-line" />
          <div className="h-4 w-2/3 rounded skeleton-line" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error || 'Receipt not found.'}</p>
          <Link
            to={user ? getHomePathForRole(user.role) : '/'}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const { booking, transaction } = data;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 animate-page-enter">
      <div className="mb-4 flex items-center justify-between no-print">
        <Link
          to={user ? getHomePathForRole(user.role) : '/'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Print Receipt</span>
        </button>
      </div>

      <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-xl font-extrabold text-slate-900">Sahulat Services</p>
            <p className="mt-1 text-xs text-slate-500">
              Official Service & Wallet Payment Receipt
            </p>
          </div>
          <div className="sm:text-right">
            <p className="font-mono tabular-nums text-sm font-bold text-indigo-700">
              {transaction ? transaction.receiptNumber : 'UNPAID-DRAFT'}
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
              Tracking: {booking.trackingNumber}
            </p>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div>
              <span className="text-slate-500 block mb-1">Customer</span>
              <p className="font-semibold text-slate-900">{booking.customerName}</p>
              {booking.customerEmail && <p className="text-slate-600">{booking.customerEmail}</p>}
              <p className="text-slate-600 mt-1">
                {booking.address}, {booking.area}
              </p>
            </div>

            <div>
              <span className="text-slate-500 block mb-1">Service Provider</span>
              {booking.providerName ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{booking.providerName}</span>
                    {Boolean(booking.providerVerified) && <VerifiedBadge compact />}
                  </div>
                  <p className="text-slate-600">{booking.providerSpecialty || booking.category}</p>
                </>
              ) : (
                <p className="text-slate-600">Open dispatch queue</p>
              )}
              <p className="text-slate-500 font-mono tabular-nums mt-1">
                Scheduled: {new Date(booking.scheduledAt).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Line Item */}
          <div className="border-t border-b border-slate-200 py-4">
            <div className="flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold text-slate-900">{booking.serviceTitle}</p>
                <p className="text-xs text-slate-500">
                  {booking.category} · Status: {booking.status}
                </p>
              </div>
              <p className="font-mono tabular-nums font-bold text-slate-900">
                PKR {booking.amount.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Payment Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs space-y-1">
              {transaction ? (
                <>
                  <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Paid via Simulated Sahulat Wallet</span>
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Idempotency Key: {transaction.idempotencyKey}
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-slate-500">
                    Settled: {new Date(transaction.createdAt).toLocaleString()}
                  </p>
                </>
              ) : (
                <p className="font-semibold text-amber-700">
                  Payment Status: Unpaid (pay from Customer Dashboard)
                </p>
              )}
            </div>

            <div className="sm:text-right">
              <span className="text-xs text-slate-500 block">Total Amount</span>
              <span className="font-mono tabular-nums text-2xl font-extrabold text-slate-900">
                PKR {booking.amount.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Immutable Status Audit Trail */}
          {booking.statusHistory && booking.statusHistory.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <h2 className="text-xs font-semibold text-slate-700 mb-2">
                Immutable Status Audit Log
              </h2>
              <ul className="space-y-1.5 text-xs">
                {booking.statusHistory.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 text-slate-600">
                    <span>
                      <strong className="text-slate-900">{h.status}</strong> · {h.updatedByName} ({h.updatedByRole})
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {new Date(h.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}

function App() {
  // Vite exposes the deployment base (e.g. "/sahulatfrontend/" on GitHub
  // Pages). React Router needs it without the trailing slash.
  const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<Landing />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />

              <Route
                path="/customer"
                element={
                  <ProtectedRoute allowedRoles={['Customer']}>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/provider"
                element={
                  <ProtectedRoute allowedRoles={['Provider']}>
                    <ProviderDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/provider/apply"
                element={
                  <ProtectedRoute allowedRoles={['Provider']}>
                    <ProviderApply />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['Admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/receipt/:bookingId"
                element={
                  <ProtectedRoute allowedRoles={['Customer', 'Provider', 'Admin']}>
                    <BookingReceipt />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>

          <footer className="border-t border-slate-200 bg-white no-print">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
              <span>Sahulat Services Platform</span>
              <span>Verified Home & Technical Dispatch</span>
            </div>
          </footer>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

// Old tabs from port 3000 cannot reach the API after the app moved to 3001.
// Redirect them once so register/login requests hit the running server.
if (
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') &&
  window.location.port === '3000'
) {
  window.location.replace(
    `${window.location.protocol}//${window.location.hostname}:3001${window.location.pathname}${window.location.search}${window.location.hash}`
  );
} else {
  createRoot(document.getElementById('root')!).render(<App />);
}