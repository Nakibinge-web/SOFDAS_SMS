import { contextBridge, ipcRenderer } from 'electron';

const desktopBridge = {
  isDesktop: true as const,
  platform: process.platform,
  appVersion: '1.0.0',
  getApiUrl: (): Promise<string> => ipcRenderer.invoke('config:get-api-url'),
  getToken: (): Promise<string | null> => ipcRenderer.invoke('auth:get-token'),
  setToken: (token: string): Promise<void> => {
    if (typeof token !== 'string' || !token.trim()) {
      return Promise.reject(new Error('Invalid token'));
    }
    return ipcRenderer.invoke('auth:set-token', token);
  },
  clearToken: (): Promise<void> => ipcRenderer.invoke('auth:clear-token'),
  getAutoLaunch: (): Promise<boolean> => ipcRenderer.invoke('app:get-auto-launch'),
  setAutoLaunch: (enabled: boolean): Promise<boolean> => {
    if (typeof enabled !== 'boolean') {
      return Promise.reject(new Error('Expected boolean'));
    }
    return ipcRenderer.invoke('app:set-auto-launch', enabled);
  },
};

contextBridge.exposeInMainWorld('desktopBridge', desktopBridge);
