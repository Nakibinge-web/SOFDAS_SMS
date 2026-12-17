import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/endpoints';
import { initializeApiClient, setUnauthorizedHandler } from '../api/client';
import { tokenStorage } from '../services/tokenStorage';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasRole: (role: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = tokenStorage.getSync();
    if (!token) {
      setUser(null);
      return;
    }
    try {
      const { data } = await authApi.me();
      setUser(data.data);
    } catch {
      await tokenStorage.clear();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    let mounted = true;

    (async () => {
      try {
        await initializeApiClient();
        const token = tokenStorage.getSync();
        if (token && mounted) {
          const { data } = await authApi.me();
          if (mounted) setUser(data.data);
        }
      } catch {
        await tokenStorage.clear();
        if (mounted) setUser(null);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [clearSession]);

  const login = useCallback(async (email: string, password: string): Promise<User> => {
    const platform = window.desktopBridge ? 'desktop' : 'web';
    const { data } = await authApi.login({ email, password, device_name: platform });
    await tokenStorage.save(data.data.token);
    setUser(data.data.user);
    return data.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors when clearing local session
    } finally {
      await tokenStorage.clear();
      setUser(null);
    }
  }, []);

  const roleNames = user?.roles?.map((r) => (typeof r === 'string' ? r : r.name)) ?? [];

  const hasRole = useCallback((role: string) => roleNames.includes(role), [roleNames]);
  const hasAnyRole = useCallback((roles: string[]) => roles.some((r) => roleNames.includes(r)), [roleNames]);

  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (roleNames.includes('super_admin')) return true;
      return user.permissions?.includes(permission) ?? false;
    },
    [user, roleNames]
  );

  const hasAnyPermission = useCallback(
    (permissions: string[]) => permissions.some((p) => hasPermission(p)),
    [hasPermission]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        login,
        logout,
        refreshUser,
        hasPermission,
        hasAnyPermission,
        hasRole,
        hasAnyRole,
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
