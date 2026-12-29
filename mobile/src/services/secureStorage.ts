import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'sms_mobile_auth_token';

let cachedToken: string | null = null;

export const secureStorage = {
  async loadToken(): Promise<string | null> {
    try {
      if (Platform.OS === 'web') {
        cachedToken = typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;
      } else {
        cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
      }
      return cachedToken;
    } catch {
      return null;
    }
  },

  getCachedToken(): string | null {
    return cachedToken;
  },

  async saveToken(token: string): Promise<void> {
    cachedToken = token;
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TOKEN_KEY, token);
      }
      return;
    }
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  },

  async clearToken(): Promise<void> {
    cachedToken = null;
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(TOKEN_KEY);
      }
      return;
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  },
};
