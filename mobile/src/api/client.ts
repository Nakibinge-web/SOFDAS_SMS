import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import { secureStorage } from '../services/secureStorage';
import type { ApiResponse } from '../types';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000/api/v1';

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
    if (!error.response) return `Cannot connect to server (${API_BASE_URL}). Verify your backend is running.`;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}
