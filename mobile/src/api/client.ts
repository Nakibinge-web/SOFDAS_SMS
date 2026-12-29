import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';
import { secureStorage } from '../services/secureStorage';
import type { ApiResponse } from '../types';

function isPrivateOrLocalHost(host: string): boolean {
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '10.0.2.2' ||
    /^10\.\d+\.\d+\.\d+$/.test(host) ||
    /^192\.168\.\d+\.\d+$/.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/.test(host)
  );
}

function extractLanIpv4FromUri(raw: unknown): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const withoutScheme = raw.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  const authority = withoutScheme.split('/')[0] ?? '';
  const host = authority.split(':')[0]?.trim() ?? '';

  // Only adopt non-loopback IPv4 LAN addresses (skip localhost, 127.0.0.1, and tunnel domains like *.exp.direct)
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return null;
  if (host === '127.0.0.1' || host === '0.0.0.0') return null;
  return host;
}

function getExpoMetroHost(): string | null {
  const candidates: unknown[] = [
    Constants.expoConfig?.hostUri,
    Constants.expoGoConfig?.debuggerHost,
    (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost,
    (Constants as any)?.manifest?.debuggerHost,
    Constants.experienceUrl,
    Constants.linkingUri,
    (NativeModules as any)?.SourceCode?.scriptURL,
  ];

  for (const candidate of candidates) {
    const host = extractLanIpv4FromUri(candidate);
    if (host) return host;
  }

  return null;
}

export function resolveApiBaseUrl(
  configuredUrl = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000/api/v1'
): string {
  const configured = configuredUrl.trim();
  const match = configured.match(/^(https?:\/\/)([^/:]+)(:\d+)?(\/.*)?$/i);
  if (!match) return configured;

  const [, protocol, configuredHost, port = '', path = ''] = match;
  if (!isPrivateOrLocalHost(configuredHost)) {
    return configured;
  }

  // Mobile web opened from another device via the host PC's LAN IP/hostname
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      const browserHost = window.location.hostname;
      if (
        (configuredHost === 'localhost' || configuredHost === '127.0.0.1') &&
        browserHost &&
        browserHost !== 'localhost' &&
        browserHost !== '127.0.0.1'
      ) {
        return `${protocol}${browserHost}${port}${path}`;
      }
    }
    return configured;
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const metroHost = getExpoMetroHost();
    // On a physical device via Expo Go (or LAN dev build), rewrite localhost/stale LAN IP to the host PC's live IP
    if (metroHost && configuredHost !== metroHost) {
      return `${protocol}${metroHost}${port}${path}`;
    }

    // On Android Emulator running over loopback/adb reverse, localhost maps to the host PC via 10.0.2.2
    if (
      !metroHost &&
      Platform.OS === 'android' &&
      (configuredHost === 'localhost' || configuredHost === '127.0.0.1')
    ) {
      return `${protocol}10.0.2.2${port}${path}`;
    }
  }

  return configured;
}

export const API_BASE_URL = resolveApiBaseUrl();

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedCallback(cb: () => void): void {
  onUnauthorized = cb;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = secureStorage.getCachedToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['X-Client-Platform'] = `mobile-${Platform.OS}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && !url.includes('/auth/login')) {
      await secureStorage.clearToken();
      if (onUnauthorized) {
        onUnauthorized();
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(error: unknown, fallback = 'Request failed.'): string {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    const data = error.response?.data;
    if (data?.errors) {
      const key = Object.keys(data.errors)[0];
      if (key && data.errors[key]?.[0]) return data.errors[key][0];
    }
    if (data?.message) return data.message;
    if (error.code === 'ECONNABORTED') return 'Request timed out. Check your network connection.';
    if (!error.response) {
      return `Cannot connect to server (${API_BASE_URL}). Verify the backend is running on all interfaces (e.g. php artisan serve --host=0.0.0.0 --port=8000) and your firewall allows the API port.`;
    }
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
