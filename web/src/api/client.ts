import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { tokenStorage } from '../services/tokenStorage';
import type { ApiResponse } from '../types';

const CONFIGURED_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

/**
 * Resolves the API base URL dynamically when configured with localhost/127.0.0.1.
 * If a user opens the web app from another device via the host PC's LAN IP or hostname
 * (e.g. http://192.168.1.9:5173), localhost is replaced with that active host while
 * preserving the configured protocol, port, and API path.
 */
export function resolveWebApiBaseUrl(
  configuredUrl = CONFIGURED_API_URL,
  currentHostname?: string
): string {
  const configured = configuredUrl.trim();
  const match = configured.match(/^(https?:\/\/)([^/:]+)(:\d+)?(\/.*)?$/i);
  if (!match) return configured;

  const [, protocol, configuredHost, port = '', path = ''] = match;
  if (configuredHost !== 'localhost' && configuredHost !== '127.0.0.1') {
    return configured;
  }

  const activeHost =
    currentHostname !== undefined
      ? currentHostname.trim()
      : typeof window !== 'undefined' && !window.desktopBridge
        ? window.location?.hostname?.trim() || ''
        : '';

  if (activeHost && activeHost !== 'localhost' && activeHost !== '127.0.0.1') {
    return `${protocol}${activeHost}${port}${path}`;
  }

  return configured;
}

const DEFAULT_API_URL = resolveWebApiBaseUrl();

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: DEFAULT_API_URL,
  timeout: 20000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

export async function initializeApiClient(): Promise<void> {
  if (window.desktopBridge) {
    const desktopUrl = await window.desktopBridge.getApiUrl();
    if (desktopUrl) {
      apiClient.defaults.baseURL = desktopUrl;
    }
  }
  await tokenStorage.load();
}

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStorage.getSync();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['X-Client-Platform'] = window.desktopBridge ? 'desktop' : 'web';
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const status = error.response?.status;
    const reqUrl = error.config?.url || '';
    if (status === 401 && !reqUrl.includes('/auth/login')) {
      await tokenStorage.clear();
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    return Promise.reject(error);
  }
);

export function extractApiError(error: unknown, fallback = 'An unexpected error occurred.'): string {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    const data = error.response?.data;
    if (data?.errors) {
      const firstKey = Object.keys(data.errors)[0];
      if (firstKey && data.errors[firstKey]?.[0]) {
        return data.errors[firstKey][0];
      }
    }
    if (data?.message) {
      return data.message;
    }
    if (error.code === 'ECONNABORTED') {
      return 'Request timed out. Please check your connection to the server.';
    }
    if (!error.response) {
      return 'Unable to reach the School Management API server. Verify the backend is running.';
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}
