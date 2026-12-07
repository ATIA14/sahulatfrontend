import React, { useCallback, useEffect, useState } from 'react';
import api, { getAuthToken, setAuthToken } from '../api/axios';
import { NotificationItem, User } from '../types';
import { AuthContext, RegisterPayload } from './authStore';

export function AuthProvider({ children }: { children: React.ReactNode }) {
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
