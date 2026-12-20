import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyWindowBounds,
  clearSession,
  destroyWindow,
  getFileFingerprint,
  getRecentFiles,
  getStartupFiles,
  getWindowBounds,
  isTauriRuntime,
  loadSession,
  loadSettings,
  onCloseRequested,
  onWindowMoved,
  openDefaultAppsSettings,
  openExternalUrl,
  pickOpenFiles,
  pickSaveFile,
  printWindow,
  readDocument,
  readLocalImage,
  saveDraft,
  saveSession,
  saveSettings,
  setRecentFiles,
  writeDocument,
} from '../../src/lib/platform';
import { DEFAULT_APP_SETTINGS, SCHEMA_VERSION } from '../../src/session/types';

const windowWithTauri = window as unknown as { __TAURI_INTERNALS__?: unknown };

describe('platform bridge', () => {
  afterEach(() => {
    delete windowWithTauri.__TAURI_INTERNALS__;
  });

  it('detects when Tauri internals are missing', () => {
    expect(isTauriRuntime()).toBe(false);
  });

  it('detects the Tauri runtime marker', () => {
    windowWithTauri.__TAURI_INTERNALS__ = {};
    expect(isTauriRuntime()).toBe(true);
  });

  it('returns no startup files outside Tauri', async () => {
    await expect(getStartupFiles()).resolves.toEqual([]);
  });

  it('rejects native dialogs, file commands and printing outside Tauri', async () => {
    await expect(pickOpenFiles()).rejects.toThrow(/aplicación de escritorio/);
    await expect(pickSaveFile()).rejects.toThrow(/aplicación de escritorio/);
    await expect(printWindow()).rejects.toThrow(/aplicación de escritorio/);
    await expect(readDocument('C:\\notas\\a.txt')).rejects.toThrow(/aplicación de escritorio/);
    await expect(writeDocument('C:\\notas\\a.txt', 'hola', 'utf-8', 'crlf')).rejects.toThrow(
      /aplicación de escritorio/,
    );
  });

  it('returns no recent files and skips persistence outside Tauri', async () => {
    await expect(getRecentFiles()).resolves.toEqual([]);
    await expect(setRecentFiles(['C:\\notas\\a.txt'])).resolves.toBeUndefined();
  });

  it('returns empty session defaults and no-op window/session commands outside Tauri', async () => {
    await expect(loadSession()).resolves.toEqual({ session: null, drafts: [] });
    await expect(loadSettings()).resolves.toEqual({
      ...DEFAULT_APP_SETTINGS,
      schemaVersion: SCHEMA_VERSION,
    });
    await expect(saveDraft('tab-1', 'texto')).resolves.toBeUndefined();
    await expect(
      saveSession({
        schemaVersion: SCHEMA_VERSION,
        tabs: [],
        activeTabId: null,
        nextTabNumber: 2,
      }),
    ).resolves.toBeUndefined();
    await expect(clearSession()).resolves.toBeUndefined();
    await expect(saveSettings(DEFAULT_APP_SETTINGS)).resolves.toBeUndefined();
    await expect(getWindowBounds()).resolves.toBeNull();
    await expect(
      applyWindowBounds({ x: 0, y: 0, width: 800, height: 600, maximized: false }),
    ).resolves.toBeUndefined();
    await expect(destroyWindow()).resolves.toBeUndefined();
    const stopClose = await onCloseRequested(() => undefined);
    expect(() => stopClose()).not.toThrow();
    const stopMove = await onWindowMoved(() => undefined);
    expect(() => stopMove()).not.toThrow();
    await expect(getFileFingerprint('C:\\notas\\a.txt')).rejects.toThrow(
      /aplicación de escritorio/,
    );
    await expect(readLocalImage('C:\\notas\\doc.md', 'foto.png')).rejects.toThrow(
      /aplicación de escritorio/,
    );
    await expect(openDefaultAppsSettings()).rejects.toThrow(/aplicación de escritorio/);
  });

  it('opens only allowed external URLs and rejects unsafe protocols', async () => {
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await expect(openExternalUrl('https://example.com')).resolves.toBeUndefined();
      expect(openSpy).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
      openSpy.mockClear();
      await expect(openExternalUrl('javascript:alert(1)')).rejects.toThrow(/protocolo permitido/);
      await expect(openExternalUrl('file:///C:/nota.txt')).rejects.toThrow(/protocolo permitido/);
      expect(openSpy).not.toHaveBeenCalled();
    } finally {
      openSpy.mockRestore();
    }
  });
});
