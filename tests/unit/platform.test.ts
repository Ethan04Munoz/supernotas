import { afterEach, describe, expect, it } from 'vitest';
import {
  getRecentFiles,
  getStartupFiles,
  isTauriRuntime,
  pickOpenFiles,
  pickSaveFile,
  printWindow,
  readDocument,
  setRecentFiles,
  writeDocument,
} from '../../src/lib/platform';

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
});
