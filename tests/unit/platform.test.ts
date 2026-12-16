import { afterEach, describe, expect, it } from 'vitest';
import {
  getStartupFiles,
  isTauriRuntime,
  pickOpenFiles,
  pickSaveFile,
  printWindow,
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

  it('rejects native dialogs and printing outside Tauri', async () => {
    await expect(pickOpenFiles()).rejects.toThrow(/aplicación de escritorio/);
    await expect(pickSaveFile()).rejects.toThrow(/aplicación de escritorio/);
    await expect(printWindow()).rejects.toThrow(/aplicación de escritorio/);
  });
});
