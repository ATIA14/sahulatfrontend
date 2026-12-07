import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { setAuthToken } from '../api/axios';
import { NotificationItem, User, UserRole } from '../types';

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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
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

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
