import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { mobileApi } from '../api/endpoints';
import { setUnauthorizedCallback } from '../api/client';
import { secureStorage } from '../services/secureStorage';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setUnauthorizedCallback(() => setUser(null));
    let active = true;

    (async () => {
      try {
        const token = await secureStorage.loadToken();
        if (token && active) {
          const { data } = await mobileApi.me();
          if (active) setUser(data.data);
        }
      } catch {
        await secureStorage.clearToken();
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { data } = await mobileApi.login(email.trim(), password);
    await secureStorage.saveToken(data.data.token);
    setUser(data.data.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await mobileApi.logout();
    } catch {
      // Ignore network error during logout
    } finally {
      await secureStorage.clearToken();
      setUser(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const { data } = await mobileApi.me();
    setUser(data.data);
  }, []);

  const roleNames = user?.roles?.map((r) => r.name) ?? [];
  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (roleNames.includes('super_admin')) return true;
      return user.permissions?.includes(permission) ?? false;
    },
    [user, roleNames]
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
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
