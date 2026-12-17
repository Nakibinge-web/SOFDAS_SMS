import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Electron Desktop Security Baseline', () => {
  const mainSource = fs.readFileSync(path.resolve(__dirname, '../../electron/main.ts'), 'utf8');
  const preloadSource = fs.readFileSync(path.resolve(__dirname, '../../electron/preload.ts'), 'utf8');

  it('enforces contextIsolation, sandbox, and disables nodeIntegration', () => {
    expect(mainSource).toContain('contextIsolation: true');
    expect(mainSource).toContain('nodeIntegration: false');
    expect(mainSource).toContain('sandbox: true');
    expect(mainSource).toContain('webSecurity: true');
  });

  it('uses safeStorage for auth token encryption and exposes narrow contextBridge API', () => {
    expect(mainSource).toContain('safeStorage.isEncryptionAvailable()');
    expect(preloadSource).toContain("contextBridge.exposeInMainWorld('desktopBridge'");
    expect(preloadSource).not.toContain('require(');
    expect(preloadSource).not.toContain('child_process');
  });
});
