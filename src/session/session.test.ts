import { describe, expect, it, vi } from 'vitest';
import { sameFingerprint } from '../files/fingerprint';
import { createUntitledTab, type Tab } from '../state/tabs';
import { restoreSession, type RestoreDocument } from './restore';
import { buildSessionFile } from './snapshot';
import {
  DEFAULT_APP_SETTINGS,
  normalizeSettings,
  SCHEMA_VERSION,
  type DraftContent,
  type SessionBundle,
  type SessionFile,
  type SessionTab,
} from './types';

const F1 = { modifiedMs: 100, size: 4, hash: 'hash-1' };
const F2 = { modifiedMs: 200, size: 5, hash: 'hash-2' };

function sessionTab(overrides: Partial<SessionTab> = {}): SessionTab {
  return {
    id: 'tab-1',
    title: 'Nota.txt',
    path: 'C:\\notas\\Nota.txt',
    encoding: 'utf-8',
    lineEnding: 'crlf',
    savedEncoding: 'utf-8',
    savedLineEnding: 'crlf',
    dirty: false,
    contentDirty: false,
    cursor: { anchor: 3, head: 1 },
    scroll: { top: 24, left: 0 },
    zoom: 110,
    savedFingerprint: F1,
    ...overrides,
  };
}

function bundle(
  tabs: SessionTab[],
  drafts: DraftContent[] = [],
  overrides: Partial<SessionFile> = {},
): SessionBundle {
  return {
    session: {
      schemaVersion: SCHEMA_VERSION,
      tabs,
      activeTabId: tabs[0]?.id ?? null,
      nextTabNumber: 2,
      ...overrides,
    },
    drafts,
  };
}

function disk(text: string, overrides: Partial<RestoreDocument> = {}): RestoreDocument {
  return {
    path: 'C:\\notas\\Nota.txt',
    text,
    encoding: 'utf-8',
    lineEnding: 'crlf',
    fingerprint: F1,
    ...overrides,
  };
}

describe('settings normalization and snapshots', () => {
  it('normalizes partial or invalid settings and clamps values', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_APP_SETTINGS);
    expect(
      normalizeSettings({
        startup: 'blank',
        theme: 'dark',
        wordWrap: false,
        lineNumbers: true,
        statusBar: false,
        fontFamily: 'Courier New',
        fontSize: 99,
        window: { x: 10.4, y: 20.6, width: 900.2, height: 600.8, maximized: true },
      }),
    ).toEqual({
      schemaVersion: SCHEMA_VERSION,
      startup: 'blank',
      theme: 'dark',
      wordWrap: false,
      lineNumbers: true,
      statusBar: false,
      fontFamily: 'Courier New',
      fontSize: 48,
      window: { x: 10, y: 21, width: 900, height: 601, maximized: true },
      previewWidth: 0.5,
    });
    expect(normalizeSettings({ previewWidth: 0.1 }).previewWidth).toBe(0.25);
    expect(normalizeSettings({ previewWidth: 0.95 }).previewWidth).toBe(0.75);
    expect(normalizeSettings({ previewWidth: 0.62 }).previewWidth).toBe(0.62);
    expect(normalizeSettings({ previewWidth: Number.NaN }).previewWidth).toBe(0.5);
    expect(
      normalizeSettings({
        startup: 'otro',
        theme: 'neon',
        fontFamily: '   ',
        fontSize: 1,
        window: { x: 1, y: 2, width: 0, height: 10, maximized: false },
      }),
    ).toMatchObject({
      startup: 'continue',
      theme: 'system',
      fontFamily: 'Consolas',
      fontSize: 8,
      window: null,
    });
  });

  it('builds a session snapshot with cursor, scroll, zoom and fingerprints', () => {
    const tabs: Tab[] = [
      {
        ...createUntitledTab(1),
        id: 'tab-1',
        title: 'Nota.txt',
        path: 'C:\\notas\\Nota.txt',
        dirty: true,
        contentDirty: true,
        loadRevision: 2,
        baselineText: 'base',
        documentText: 'borrador',
        savedFingerprint: F1,
        cursor: { anchor: 0, head: 0 },
        scroll: { top: 0, left: 0 },
      },
    ];
    const snapshot = buildSessionFile({
      tabs,
      activeTabId: 'tab-1',
      nextTabNumber: 4,
      tabZoom: { 'tab-1': 250 },
      getView: () => ({
        text: 'borrador',
        cursor: { anchor: 8, head: 2 },
        scroll: { top: 120.5, left: 4 },
      }),
    });

    expect(snapshot).toEqual({
      schemaVersion: SCHEMA_VERSION,
      activeTabId: 'tab-1',
      nextTabNumber: 4,
      tabs: [
        {
          id: 'tab-1',
          title: 'Nota.txt',
          path: 'C:\\notas\\Nota.txt',
          encoding: 'utf-8',
          lineEnding: 'crlf',
          savedEncoding: 'utf-8',
          savedLineEnding: 'crlf',
          dirty: true,
          contentDirty: true,
          cursor: { anchor: 8, head: 2 },
          scroll: { top: 120.5, left: 4 },
          zoom: 250,
          savedFingerprint: F1,
          previewOpen: false,
        },
      ],
    });

    const previewSnapshot = buildSessionFile({
      tabs: [{ ...tabs[0], previewOpen: true }],
      activeTabId: 'tab-1',
      nextTabNumber: 4,
      tabZoom: { 'tab-1': 250 },
      getView: () => null,
    });
    expect(previewSnapshot.tabs[0].previewOpen).toBe(true);

    const empty = buildSessionFile({
      tabs,
      activeTabId: 'tab-1',
      nextTabNumber: 1,
      tabZoom: {},
      getView: () => null,
      empty: true,
    });
    expect(empty).toEqual({
      schemaVersion: SCHEMA_VERSION,
      tabs: [],
      activeTabId: null,
      nextTabNumber: 2,
    });
    expect(sameFingerprint(F1, { ...F1, modifiedMs: 999 })).toBe(true);
    expect(sameFingerprint(F1, F2)).toBe(false);
    expect(sameFingerprint(F1, null)).toBe(false);
  });
});

describe('session restoration', () => {
  it('restores a clean unchanged tab with cursor, scroll and zoom', async () => {
    const read = vi.fn(async () => disk('hola'));
    const restored = await restoreSession(
      bundle([sessionTab()], [{ tabId: 'tab-1', text: 'hola' }], {
        activeTabId: 'tab-1',
        nextTabNumber: 5,
      }),
      read,
    );

    expect(read).toHaveBeenCalledWith('C:\\notas\\Nota.txt');
    expect(restored.notices).toEqual([]);
    expect(restored.activeTabId).toBe('tab-1');
    expect(restored.nextTabNumber).toBe(5);
    expect(restored.zoom).toEqual({ 'tab-1': 110 });
    expect(restored.tabs[0]).toMatchObject({
      id: 'tab-1',
      title: 'Nota.txt',
      path: 'C:\\notas\\Nota.txt',
      dirty: false,
      contentDirty: false,
      conflict: false,
      fileMissing: false,
      documentText: 'hola',
      baselineText: 'hola',
      savedFingerprint: F1,
      savedEncoding: 'utf-8',
      savedLineEnding: 'crlf',
      loadRevision: 1,
      cursor: { anchor: 3, head: 1 },
      scroll: { top: 24, left: 0 },
    });
  });

  it('restores the per-tab preview state only for Markdown documents', async () => {
    const read = vi.fn(async () => disk('# Hola'));
    const restored = await restoreSession(
      bundle(
        [
          sessionTab({
            id: 'tab-1',
            path: 'C:\\notas\\Doc.md',
            title: 'Doc.md',
            previewOpen: true,
          }),
          sessionTab({ id: 'tab-2', path: 'C:\\notas\\Nota.txt', previewOpen: true }),
        ],
        [],
        { activeTabId: 'tab-1', nextTabNumber: 3 },
      ),
      read,
    );

    expect(restored.tabs[0].previewOpen).toBe(true);
    expect(restored.tabs[1].previewOpen).toBe(false);

    const legacy = await restoreSession(
      bundle([
        {
          ...sessionTab({ id: 'tab-3', path: 'C:\\notas\\Doc.md', title: 'Doc.md' }),
          previewOpen: undefined,
        },
      ]),
      read,
    );
    expect(legacy.tabs[0].previewOpen).toBe(false);
  });

  it('reloads an externally changed file when the tab was clean', async () => {
    const restored = await restoreSession(
      bundle([sessionTab()], [{ tabId: 'tab-1', text: 'hola' }]),
      async () =>
        disk('contenido nuevo', {
          encoding: 'windows-1252',
          lineEnding: 'lf',
          fingerprint: F2,
        }),
    );

    expect(restored.notices).toEqual([]);
    expect(restored.tabs[0]).toMatchObject({
      documentText: 'contenido nuevo',
      baselineText: 'contenido nuevo',
      encoding: 'windows-1252',
      lineEnding: 'lf',
      savedEncoding: 'windows-1252',
      savedLineEnding: 'lf',
      dirty: false,
      contentDirty: false,
      conflict: false,
      savedFingerprint: F2,
    });
  });

  it('keeps the draft and marks conflict when both sides changed', async () => {
    const dirtyTab = sessionTab({ dirty: true, contentDirty: true });
    const restored = await restoreSession(
      bundle([dirtyTab], [{ tabId: 'tab-1', text: 'borrador local' }]),
      async () => disk('cambio externo', { fingerprint: F2 }),
    );

    expect(restored.tabs[0]).toMatchObject({
      documentText: 'borrador local',
      baselineText: 'cambio externo',
      dirty: true,
      contentDirty: true,
      conflict: true,
      fileMissing: false,
      savedFingerprint: F1,
      encoding: 'utf-8',
      lineEnding: 'crlf',
    });
    expect(restored.notices).toEqual([
      '«Nota.txt» cambió fuera de SuperNotas. Se conserva el borrador; al guardar podrás sobrescribir o guardar como.',
    ]);
  });

  it('restores a dirty draft when the file did not change, including metadata-only edits', async () => {
    const dirtyTab = sessionTab({ dirty: true, contentDirty: true });
    const restored = await restoreSession(
      bundle([dirtyTab], [{ tabId: 'tab-1', text: 'hola local' }]),
      async () => disk('hola'),
    );
    expect(restored.tabs[0]).toMatchObject({
      documentText: 'hola local',
      baselineText: 'hola',
      dirty: true,
      contentDirty: true,
      conflict: false,
      savedFingerprint: F1,
    });
    expect(restored.notices).toEqual([]);

    const metadataTab = sessionTab({
      dirty: true,
      contentDirty: false,
      encoding: 'utf-16le',
      lineEnding: 'cr',
      savedEncoding: 'utf-8',
      savedLineEnding: 'crlf',
    });
    const metadataRestored = await restoreSession(
      bundle([metadataTab], [{ tabId: 'tab-1', text: 'hola' }]),
      async () => disk('hola'),
    );
    expect(metadataRestored.tabs[0]).toMatchObject({
      documentText: 'hola',
      dirty: true,
      contentDirty: false,
      conflict: false,
      encoding: 'utf-16le',
      lineEnding: 'cr',
      savedEncoding: 'utf-8',
      savedLineEnding: 'crlf',
    });
  });

  it('keeps text, flags missing files and warns when a file disappeared', async () => {
    const missing = async () => {
      throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
    };

    const dirtyRestored = await restoreSession(
      bundle(
        [sessionTab({ dirty: true, contentDirty: true })],
        [{ tabId: 'tab-1', text: 'texto conservado' }],
      ),
      missing,
    );
    expect(dirtyRestored.tabs[0]).toMatchObject({
      documentText: 'texto conservado',
      baselineText: null,
      dirty: true,
      fileMissing: true,
      conflict: false,
    });
    expect(dirtyRestored.notices).toEqual([
      '«Nota.txt» ya no existe. Se conserva el texto; al guardar se pedirá un destino.',
    ]);

    const cleanRestored = await restoreSession(
      bundle([sessionTab()], [{ tabId: 'tab-1', text: 'texto limpio' }]),
      missing,
    );
    expect(cleanRestored.tabs[0]).toMatchObject({
      documentText: 'texto limpio',
      baselineText: null,
      dirty: false,
      contentDirty: false,
      fileMissing: true,
    });
    expect(cleanRestored.notices).toHaveLength(1);
  });

  it('restores untitled drafts with their modified state', async () => {
    const read = vi.fn(async () => disk('x'));
    const restored = await restoreSession(
      bundle(
        [
          sessionTab({
            path: null,
            title: 'Sin título',
            savedFingerprint: null,
            dirty: true,
            contentDirty: true,
          }),
        ],
        [{ tabId: 'tab-1', text: 'sin guardar' }],
      ),
      read,
    );
    expect(read).not.toHaveBeenCalled();
    expect(restored.tabs[0]).toMatchObject({
      path: null,
      title: 'Sin título',
      documentText: 'sin guardar',
      baselineText: null,
      dirty: true,
      contentDirty: true,
      conflict: false,
      fileMissing: false,
    });

    const blankRestored = await restoreSession(
      bundle([sessionTab({ path: null, title: 'Sin título', savedFingerprint: null })]),
      read,
    );
    expect(blankRestored.tabs[0]).toMatchObject({
      documentText: '',
      dirty: false,
      contentDirty: false,
    });
  });

  it('starts blank for empty, incompatible or invalid sessions and repairs numbering', async () => {
    const read = vi.fn(async () => disk('x'));

    const incompatible = await restoreSession(
      {
        session: {
          schemaVersion: 99,
          tabs: [sessionTab()],
          activeTabId: 'tab-1',
          nextTabNumber: 2,
        },
        drafts: [],
      },
      read,
    );
    expect(incompatible.tabs).toHaveLength(1);
    expect(incompatible.tabs[0]).toMatchObject({ id: 'tab-1', title: 'Sin título', dirty: false });
    expect(incompatible.zoom).toEqual({});

    const empty = await restoreSession(
      bundle([], [], { activeTabId: null, nextTabNumber: 1 }),
      read,
    );
    expect(empty.tabs).toHaveLength(1);
    expect(empty.tabs[0].title).toBe('Sin título');

    const repaired = await restoreSession(
      bundle(
        [
          sessionTab({ id: 'tab-1' }),
          sessionTab({ id: 'tab-1', title: 'Duplicada.txt' }),
          sessionTab({
            id: 'tab-7',
            title: 'Siete.txt',
            zoom: 999,
            cursor: { anchor: 999, head: -5 },
            scroll: { top: -1, left: 2 },
          }),
        ],
        [],
        { activeTabId: 'missing', nextTabNumber: 2 },
      ),
      read,
    );
    expect(repaired.tabs.map((tab) => tab.id)).toEqual(['tab-1', 'tab-7']);
    expect(repaired.activeTabId).toBe('tab-1');
    expect(repaired.nextTabNumber).toBe(8);
    expect(repaired.zoom['tab-7']).toBe(300);
    expect(repaired.tabs[1].cursor).toEqual({ anchor: 1, head: 0 });
    expect(repaired.tabs[1].scroll).toEqual({ top: 0, left: 2 });
  });
});
