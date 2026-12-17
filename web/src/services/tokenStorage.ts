const TOKEN_KEY = 'sms_auth_token';

let inMemoryToken: string | null = null;

export const tokenStorage = {
  async load(): Promise<string | null> {
    if (window.desktopBridge) {
      inMemoryToken = await window.desktopBridge.getToken();
      return inMemoryToken;
    }

    inMemoryToken = localStorage.getItem(TOKEN_KEY);
    return inMemoryToken;
  },

  getSync(): string | null {
    if (inMemoryToken) {
      return inMemoryToken;
    }
    if (!window.desktopBridge) {
      inMemoryToken = localStorage.getItem(TOKEN_KEY);
    }
    return inMemoryToken;
  },

  async save(token: string): Promise<void> {
    inMemoryToken = token;
    if (window.desktopBridge) {
      await window.desktopBridge.setToken(token);
      return;
    }
    localStorage.setItem(TOKEN_KEY, token);
  },

  async clear(): Promise<void> {
    inMemoryToken = null;
    if (window.desktopBridge) {
      await window.desktopBridge.clearToken();
      return;
    }
    localStorage.removeItem(TOKEN_KEY);
  },
};
