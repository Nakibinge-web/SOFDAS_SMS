import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow, ipcMain, safeStorage, shell } from 'electron';

const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
const TOKEN_FILE = () => path.join(app.getPath('userData'), 'sms-auth.bin');

function readStoredToken(): string | null {
  try {
    const file = TOKEN_FILE();
    if (!fs.existsSync(file)) return null;
    const raw = fs.readFileSync(file);
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.decryptString(raw);
    }
    return raw.toString('utf8');
  } catch {
    return null;
  }
}

function writeStoredToken(token: string): void {
  const trimmed = token.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Invalid authentication token.');
  }
  const file = TOKEN_FILE();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const payload = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(trimmed)
    : Buffer.from(trimmed, 'utf8');
  fs.writeFileSync(file, payload, { mode: 0o600 });
}

function deleteStoredToken(): void {
  const file = TOKEN_FILE();
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

function resolveApiUrl(): string {
  return process.env.SMS_API_URL || process.env.VITE_API_URL || 'http://localhost:8000/api/v1';
}

function registerIpcHandlers(): void {
  ipcMain.handle('config:get-api-url', () => resolveApiUrl());

  ipcMain.handle('auth:get-token', () => readStoredToken());

  ipcMain.handle('auth:set-token', (_event, token: unknown) => {
    if (typeof token !== 'string') {
      throw new Error('Token must be a string.');
    }
    writeStoredToken(token);
  });

  ipcMain.handle('auth:clear-token', () => {
    deleteStoredToken();
  });

  ipcMain.handle('app:get-auto-launch', () => {
    if (process.platform === 'linux') return false;
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle('app:set-auto-launch', (_event, enabled: unknown) => {
    if (typeof enabled !== 'boolean') {
      throw new Error('Auto-launch flag must be a boolean.');
    }
    if (process.platform !== 'linux') {
      app.setLoginItemSettings({ openAtLogin: enabled });
    }
    return enabled;
  });
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    title: 'School Management System',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Prevent arbitrary external navigations inside the Electron frame
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedDev = isDev && targetUrl.startsWith('http://localhost:5174');
    const allowedFile = targetUrl.startsWith('file://');
    if (!allowedDev && !allowedFile) {
      event.preventDefault();
    }
  });

  if (isDev) {
    win.loadURL('http://localhost:5174');
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  return win;
}

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
