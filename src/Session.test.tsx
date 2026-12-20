import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadedDocument } from './lib/platform';
import type { SessionBundle, SessionFile, SessionTab, WindowState } from './session/types';
import { DEFAULT_APP_SETTINGS, SCHEMA_VERSION } from './session/types';

const platform = vi.hoisted(() => ({
  applyWindowBounds: vi.fn(),
  clearSession: vi.fn(),
  closeWindow: vi.fn(),
  destroyWindow: vi.fn(),
  getFileFingerprint: vi.fn(),
  getRecentFiles: vi.fn(),
  getStartupFiles: vi.fn(),
  getWindowBounds: vi.fn(),
  listSystemFonts: vi.fn(),
  loadSession: vi.fn(),
  loadSettings: vi.fn(),
  minimizeWindow: vi.fn(),
  onCloseRequested: vi.fn(),
  onFileDrop: vi.fn(),
  onSecondInstanceOpen: vi.fn(),
  onWindowMoved: vi.fn(),
  onWindowResized: vi.fn(),
  openDefaultAppsSettings: vi.fn(),
  pickOpenFiles: vi.fn(),
  pickSaveFile: vi.fn(),
  printWindow: vi.fn(),
  readDocument: vi.fn(),
  saveDraft: vi.fn(),
  saveSession: vi.fn(),
  saveSettings: vi.fn(),
  setRecentFiles: vi.fn(),
  toggleMaximizeWindow: vi.fn(),
  writeDocument: vi.fn(),
}));

vi.mock('./lib/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/platform')>();
  return { ...actual, ...platform };
});

import App from './App';

const F1 = { modifiedMs: 100, size: 6, hash: 'hash-1' };
const F2 = { modifiedMs: 200, size: 7, hash: 'hash-2' };
const F3 = { modifiedMs: 300, size: 7, hash: 'hash-3' };

let closeRequestedHandler: (() => void) | null = null;
let windowMovedHandler: (() => void) | null = null;

function editor() {
  return screen.getByRole('textbox', { name: 'Editor de texto' });
}

function activeTab() {
  return screen
    .getAllByRole('tab')
    .find((tab) => tab.getAttribute('aria-selected') === 'true') as HTMLElement;
}

async function docText(): Promise<string> {
  return Array.from(document.querySelectorAll('.cm-content .cm-line'))
    .map((line) => line.textContent ?? '')
    .join('\n');
}

function pressShortcut(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  act(() => {
    window.dispatchEvent(event);
  });
  return event;
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function renderApp() {
  const view = render(<App />);
  await settle();
  await waitFor(() => expect(platform.loadSettings).toHaveBeenCalled());
  await waitFor(() => expect(platform.loadSession).toHaveBeenCalled());
  await settle();
  await waitFor(() => expect(platform.getStartupFiles).toHaveBeenCalled());
  return view;
}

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
    cursor: { anchor: 0, head: 0 },
    scroll: { top: 0, left: 0 },
    zoom: 100,
    savedFingerprint: F1,
    ...overrides,
  };
}

function sessionFile(tabs: SessionTab[], overrides: Partial<SessionFile> = {}): SessionFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    tabs,
    activeTabId: tabs[0]?.id ?? null,
    nextTabNumber: tabs.length + 1,
    ...overrides,
  };
}

function withDrafts(session: SessionFile | null, drafts: Record<string, string>): SessionBundle {
  return {
    session,
    drafts: Object.entries(drafts).map(([tabId, text]) => ({ tabId, text })),
  };
}

function diskDocument(
  path: string,
  text: string,
  overrides: Partial<LoadedDocument> = {},
): LoadedDocument {
  return {
    path,
    text,
    encoding: 'utf-8',
    lineEnding: 'crlf',
    fingerprint: F1,
    ...overrides,
  };
}

beforeEach(() => {
  for (const mock of Object.values(platform)) mock.mockReset();
  closeRequestedHandler = null;
  windowMovedHandler = null;

  platform.applyWindowBounds.mockResolvedValue(undefined);
  platform.clearSession.mockResolvedValue(undefined);
  platform.closeWindow.mockResolvedValue(undefined);
  platform.destroyWindow.mockResolvedValue(undefined);
  platform.getFileFingerprint.mockResolvedValue(F1);
  platform.getRecentFiles.mockResolvedValue([]);
  platform.getStartupFiles.mockResolvedValue([]);
  platform.getWindowBounds.mockResolvedValue(null);
  platform.listSystemFonts.mockResolvedValue(['Consolas', 'Courier New']);
  platform.loadSession.mockResolvedValue(withDrafts(null, {}));
  platform.loadSettings.mockResolvedValue({ ...DEFAULT_APP_SETTINGS });
  platform.minimizeWindow.mockResolvedValue(undefined);
  platform.openDefaultAppsSettings.mockResolvedValue(undefined);
  platform.pickOpenFiles.mockResolvedValue([]);
  platform.pickSaveFile.mockResolvedValue(null);
  platform.printWindow.mockResolvedValue(undefined);
  platform.readDocument.mockRejectedValue({
    code: 'notFound',
    message: 'No se encontró el archivo seleccionado.',
  });
  platform.saveDraft.mockResolvedValue(undefined);
  platform.saveSession.mockResolvedValue(undefined);
  platform.saveSettings.mockResolvedValue(undefined);
  platform.setRecentFiles.mockResolvedValue(undefined);
  platform.toggleMaximizeWindow.mockResolvedValue(undefined);
  platform.writeDocument.mockResolvedValue(undefined);
  platform.onCloseRequested.mockImplementation(async (handler: () => void) => {
    closeRequestedHandler = handler;
    return () => undefined;
  });
  platform.onFileDrop.mockResolvedValue(() => undefined);
  platform.onSecondInstanceOpen.mockResolvedValue(() => undefined);
  platform.onWindowMoved.mockImplementation(async (handler: () => void) => {
    windowMovedHandler = handler;
    return () => undefined;
  });
  platform.onWindowResized.mockImplementation(async () => () => undefined);
});

describe('session persistence and restoration', () => {
  it('debounces drafts, saves on window close without dialogs, and restores tabs, cursor and zoom', async () => {
    const user = userEvent.setup();
    const savedDrafts = new Map<string, string>();
    const savedSessionRef: { current: SessionFile | null } = { current: null };
    platform.saveDraft.mockImplementation(async (tabId: string, text: string) => {
      savedDrafts.set(tabId, text);
    });
    platform.saveSession.mockImplementation(async (session: SessionFile) => {
      savedSessionRef.current = structuredClone(session);
    });

    const first = await renderApp();
    await waitFor(() => expect(closeRequestedHandler).not.toBeNull());
    await user.click(editor());
    await user.keyboard('hola mundo');
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    await waitFor(() =>
      expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 5'),
    );
    pressShortcut('=', { ctrlKey: true });
    pressShortcut('=', { ctrlKey: true });
    await waitFor(() => expect(screen.getByTestId('status-zoom')).toHaveTextContent('120 %'));

    await waitFor(() => expect(savedSessionRef.current).not.toBeNull(), { timeout: 2000 });
    expect(savedDrafts.get('tab-1')).toBe('hola mundo');
    expect(savedSessionRef.current!.tabs[0]).toMatchObject({
      id: 'tab-1',
      dirty: true,
      contentDirty: true,
      zoom: 120,
      cursor: { anchor: 4, head: 4 },
    });

    platform.saveDraft.mockClear();
    platform.saveSession.mockClear();
    await user.keyboard('!');
    act(() => closeRequestedHandler?.());
    await waitFor(() => expect(platform.destroyWindow).toHaveBeenCalledTimes(1));
    expect(platform.saveDraft).toHaveBeenCalledWith('tab-1', 'hola! mundo');
    expect(savedDrafts.get('tab-1')).toBe('hola! mundo');
    expect(savedSessionRef.current!.tabs).toHaveLength(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    first.unmount();

    platform.destroyWindow.mockClear();
    platform.loadSession.mockResolvedValue(
      withDrafts(savedSessionRef.current, Object.fromEntries(savedDrafts)),
    );
    await renderApp();

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Sin título' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('hola! mundo');
    await waitFor(() =>
      expect(screen.getByTestId('status-position')).toHaveTextContent('Ln 1, Col 6'),
    );
    await waitFor(() => expect(screen.getByTestId('status-zoom')).toHaveTextContent('120 %'));
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();
  });

  it('forced flush happens when switching tabs', async () => {
    const savedSession = { current: null as SessionFile | null };
    platform.saveSession.mockImplementation(async (session: SessionFile) => {
      savedSession.current = structuredClone(session);
    });
    const user = userEvent.setup();
    await renderApp();

    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    await waitFor(() => expect(savedSession.current?.tabs).toHaveLength(2), { timeout: 400 });
    expect(savedSession.current?.activeTabId).toBe('tab-2');
  });

  it('restores a clean tab changed externally from disk and keeps a dirty conflict marked', async () => {
    const user = userEvent.setup();
    const session = sessionFile(
      [
        sessionTab({ id: 'tab-1', title: 'Limpio.txt', path: 'C:\\notas\\Limpio.txt' }),
        sessionTab({
          id: 'tab-2',
          title: 'Conflicto.txt',
          path: 'C:\\notas\\Conflicto.txt',
          dirty: true,
          contentDirty: true,
        }),
      ],
      { activeTabId: 'tab-2', nextTabNumber: 3 },
    );
    platform.loadSession.mockResolvedValue(
      withDrafts(session, { 'tab-1': 'viejo', 'tab-2': 'borrador local' }),
    );
    platform.readDocument.mockImplementation(async (path: string) => {
      if (path === 'C:\\notas\\Limpio.txt') {
        return diskDocument(path, 'recargado', { fingerprint: F2, lineEnding: 'lf' });
      }
      return diskDocument(path, 'externo', { fingerprint: F2 });
    });
    await renderApp();

    const notice = await screen.findByRole('dialog', { name: 'Avisos de archivos' });
    expect(notice).toHaveTextContent('«Conflicto.txt» cambió fuera de SuperNotas');
    await user.click(within(notice).getByRole('button', { name: 'Aceptar' }));

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Conflicto.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('borrador local');
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Conflicto.txt' }).closest('.tab-item')).toHaveAttribute(
      'data-conflict',
      'true',
    );

    await user.click(screen.getByRole('tab', { name: 'Limpio.txt' }));
    expect(await docText()).toBe('recargado');
    expect(screen.getByTestId('status-line-ending')).toHaveTextContent('LF');
    expect(
      screen
        .getByRole('tab', { name: 'Limpio.txt' })
        .closest('.tab-item')
        ?.querySelector('[data-testid="tab-dirty-dot"]'),
    ).toBeNull();
  });

  it('offers overwrite, save as or cancel when an open file changed outside', async () => {
    const user = userEvent.setup();
    platform.pickOpenFiles.mockResolvedValueOnce(['C:\\notas\\Nota.txt']);
    platform.readDocument.mockResolvedValueOnce(diskDocument('C:\\notas\\Nota.txt', 'original'));
    await renderApp();
    pressShortcut('o', { ctrlKey: true });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Nota.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    await user.click(editor());
    await user.keyboard('cambiado ');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());
    expect(await docText()).toBe('cambiado original');

    platform.getFileFingerprint.mockResolvedValueOnce(F2);
    pressShortcut('s', { ctrlKey: true });
    const conflict = await screen.findByRole('dialog', { name: 'El archivo cambió fuera' });
    expect(conflict).toHaveTextContent('¿Quieres sobrescribir el archivo con el contenido actual');
    expect(within(conflict).getByRole('button', { name: 'Sobrescribir' })).toBeInTheDocument();
    expect(within(conflict).getByRole('button', { name: 'Guardar como…' })).toBeInTheDocument();
    await user.click(within(conflict).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(platform.writeDocument).not.toHaveBeenCalled();
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();

    platform.getFileFingerprint.mockResolvedValueOnce(F2);
    platform.writeDocument.mockResolvedValueOnce(F3);
    pressShortcut('s', { ctrlKey: true });
    const overwrite = await screen.findByRole('dialog', { name: 'El archivo cambió fuera' });
    await user.click(within(overwrite).getByRole('button', { name: 'Sobrescribir' }));
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\Nota.txt',
        'cambiado original',
        'utf-8',
        'crlf',
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument());
  });

  it('prompts for a destination when the file disappeared before saving', async () => {
    const user = userEvent.setup();
    const session = sessionFile([sessionTab({ dirty: true, contentDirty: true })]);
    platform.loadSession.mockResolvedValue(withDrafts(session, { 'tab-1': 'texto conservado' }));
    platform.readDocument.mockRejectedValue({
      code: 'notFound',
      message: 'No se encontró el archivo seleccionado.',
    });
    await renderApp();

    const notice = await screen.findByRole('dialog', { name: 'Avisos de archivos' });
    expect(notice).toHaveTextContent('ya no existe');
    await user.click(within(notice).getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\Nuevo destino.txt');
    platform.writeDocument.mockResolvedValueOnce(F3);
    pressShortcut('s', { ctrlKey: true });
    await waitFor(() => expect(platform.pickSaveFile).toHaveBeenCalledWith('C:\\notas\\Nota.txt'));
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\Nuevo destino.txt',
        'texto conservado',
        'utf-8',
        'crlf',
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Nuevo destino.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();
  });

  it('shows the save error dialog when a file cannot be written', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(editor());
    await user.keyboard('texto');
    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\Error.txt');
    platform.writeDocument.mockRejectedValueOnce({
      code: 'permissionDenied',
      message: 'No hay permisos para acceder al archivo.',
    });
    pressShortcut('s', { ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'No se pudo guardar el archivo' });
    expect(dialog).toHaveTextContent('Error.txt: No hay permisos para acceder al archivo.');
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();
  });
});

describe('closing tabs and reopening closed tabs', () => {
  it('asks Save / Do not save / Cancel on a modified tab and keeps it open when Save As is cancelled', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    await user.click(editor());
    await user.keyboard('borrador');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    pressShortcut('w', { ctrlKey: true });
    let dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    expect(within(dialog).getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'No guardar' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByRole('tab')).toHaveLength(2);

    pressShortcut('w', { ctrlKey: true });
    dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    platform.pickSaveFile.mockResolvedValueOnce(null);
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(platform.writeDocument).not.toHaveBeenCalled();
  });

  it('closes with Do not save without writing and never reopens an untitled discarded tab', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    await user.click(editor());
    await user.keyboard('no guardar');

    pressShortcut('w', { ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    await user.click(within(dialog).getByRole('button', { name: 'No guardar' }));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));
    expect(platform.writeDocument).not.toHaveBeenCalled();

    pressShortcut('T', { ctrlKey: true, shiftKey: true });
    await settle();
    expect(screen.getAllByRole('tab')).toHaveLength(1);
  });

  it('reopens saved closed tabs from disk, not from discarded drafts', async () => {
    const user = userEvent.setup();
    platform.pickOpenFiles.mockResolvedValueOnce(['C:\\notas\\Nota.txt']);
    platform.readDocument.mockResolvedValueOnce(diskDocument('C:\\notas\\Nota.txt', 'original'));
    await renderApp();
    pressShortcut('o', { ctrlKey: true });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Nota.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    pressShortcut('n', { ctrlKey: true });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Sin título 2' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    await user.click(screen.getByRole('tab', { name: 'Nota.txt' }));
    await user.click(editor());
    await user.keyboard('descartado');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    pressShortcut('w', { ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    await user.click(within(dialog).getByRole('button', { name: 'No guardar' }));
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));
    expect(activeTab()).toHaveTextContent('Sin título 2');

    platform.readDocument.mockResolvedValueOnce(diskDocument('C:\\notas\\Nota.txt', 'original'));
    pressShortcut('T', { ctrlKey: true, shiftKey: true });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Nota.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('original');
    expect(platform.readDocument).toHaveBeenLastCalledWith('C:\\notas\\Nota.txt');
  });

  it('reopens a tab saved during close', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Nueva pestaña' }));
    await user.click(editor());
    await user.keyboard('guardar y cerrar');
    pressShortcut('w', { ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\Guardada.txt');
    platform.writeDocument.mockResolvedValueOnce(F3);
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\Guardada.txt',
        'guardar y cerrar',
        'utf-8',
        'crlf',
      ),
    );
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(1));

    platform.readDocument.mockResolvedValueOnce(
      diskDocument('C:\\notas\\Guardada.txt', 'guardar y cerrar'),
    );
    pressShortcut('T', { ctrlKey: true, shiftKey: true });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Guardada.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('guardar y cerrar');
  });

  it('closes the window after closing the last tab, asking first only when it is modified', async () => {
    const user = userEvent.setup();
    const savedSessions: SessionFile[] = [];
    platform.saveSession.mockImplementation(async (session: SessionFile) => {
      savedSessions.push(structuredClone(session));
    });
    await renderApp();

    await user.click(screen.getByRole('button', { name: 'Cerrar Sin título' }));
    await waitFor(() => expect(platform.destroyWindow).toHaveBeenCalledTimes(1));
    expect(savedSessions.at(-1)).toMatchObject({
      tabs: [],
      activeTabId: null,
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks before closing a modified last tab and cancels when requested', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(editor());
    await user.keyboard('último');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());
    const closeDirtyTab = () =>
      screen.getByRole('button', { name: 'Cerrar Sin título (cambios sin guardar)' });

    await user.click(closeDirtyTab());
    let dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(platform.destroyWindow).not.toHaveBeenCalled();

    await user.click(closeDirtyTab());
    dialog = await screen.findByRole('dialog', { name: 'Cerrar pestaña' });
    await user.click(within(dialog).getByRole('button', { name: 'No guardar' }));
    await waitFor(() => expect(platform.destroyWindow).toHaveBeenCalledTimes(1));
  });
});

describe('close errors, startup settings and window bounds', () => {
  it('offers retry or close anyway when saving the session fails on close', async () => {
    const user = userEvent.setup();
    await renderApp();
    await waitFor(() => expect(closeRequestedHandler).not.toBeNull());

    platform.saveSession.mockRejectedValueOnce(new Error('disco lleno'));
    act(() => closeRequestedHandler?.());
    const dialog = await screen.findByRole('dialog', { name: 'No se pudo guardar la sesión' });
    expect(dialog).toHaveTextContent('disco lleno');
    expect(within(dialog).getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(platform.destroyWindow).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('can close anyway after repeated session write failures', async () => {
    const user = userEvent.setup();
    await renderApp();
    await waitFor(() => expect(closeRequestedHandler).not.toBeNull());

    platform.saveSession.mockRejectedValue(new Error('sin espacio'));
    act(() => closeRequestedHandler?.());
    const dialog = await screen.findByRole('dialog', { name: 'No se pudo guardar la sesión' });
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar de todos modos' }));
    await waitFor(() => expect(platform.destroyWindow).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts with a blank tab and clears the stored session when configured', async () => {
    platform.loadSettings.mockResolvedValue({ ...DEFAULT_APP_SETTINGS, startup: 'blank' });
    const session = sessionFile([sessionTab({ dirty: true, contentDirty: true })]);
    platform.loadSession.mockResolvedValue(withDrafts(session, { 'tab-1': 'borrador viejo' }));
    await renderApp();

    await waitFor(() => expect(platform.clearSession).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Sin título' })).toBeInTheDocument(),
    );
    expect(await docText()).toBe('');
    expect(platform.readDocument).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('warns in Settings when starting blank and persists settings', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    const startupSelect = within(dialog).getByLabelText('Al iniciar');
    expect(startupSelect).toHaveValue('continue');
    expect(within(dialog).queryByRole('note')).not.toBeInTheDocument();

    await user.selectOptions(startupSelect, 'blank');
    expect(within(dialog).getByRole('note')).toHaveTextContent(
      'Los borradores de la sesión actual se descartarán en el próximo inicio.',
    );
    await waitFor(
      () =>
        expect(platform.saveSettings).toHaveBeenCalledWith(
          expect.objectContaining({ startup: 'blank', schemaVersion: SCHEMA_VERSION }),
        ),
      { timeout: 1500 },
    );

    await user.selectOptions(startupSelect, 'continue');
    fireEvent.change(within(dialog).getByLabelText('Tamaño'), { target: { value: '20' } });
    await waitFor(
      () =>
        expect(platform.saveSettings).toHaveBeenCalledWith(
          expect.objectContaining({ startup: 'continue', fontSize: 20 }),
        ),
      { timeout: 1500 },
    );
  });

  it('resets preferences to defaults after confirmation without closing tabs and persists them', async () => {
    const user = userEvent.setup();
    platform.loadSettings.mockResolvedValue({
      ...DEFAULT_APP_SETTINGS,
      theme: 'dark',
      startup: 'blank',
      wordWrap: false,
      lineNumbers: true,
      statusBar: false,
      fontFamily: 'Courier New',
      fontSize: 20,
      previewWidth: 0.7,
    });
    await renderApp();
    await user.click(editor());
    await user.keyboard('texto sin guardar');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    expect(within(dialog).getByRole('radio', { name: 'Oscuro' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Ajuste de línea' })).not.toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Números de línea' })).toBeChecked();
    expect(within(dialog).getByRole('checkbox', { name: 'Barra de estado' })).not.toBeChecked();
    expect(within(dialog).getByLabelText('Fuente')).toHaveValue('Courier New');
    expect(within(dialog).getByLabelText('Tamaño')).toHaveValue(20);
    expect((within(dialog).getByLabelText('Ancho') as HTMLInputElement).value).toBe('70');
    expect(within(dialog).getByRole('note')).toHaveTextContent(
      'Los borradores de la sesión actual se descartarán en el próximo inicio.',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Restablecer ajustes…' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Restablecer ajustes' })).getByRole('button', {
        name: 'Cancelar',
      }),
    );
    expect(within(dialog).getByRole('checkbox', { name: 'Ajuste de línea' })).not.toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Restablecer ajustes…' }));
    await user.click(
      within(screen.getByRole('dialog', { name: 'Restablecer ajustes' })).getByRole('button', {
        name: 'Restablecer',
      }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole('radio', { name: 'Sistema' })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'Ajuste de línea' })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'Números de línea' })).not.toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: 'Barra de estado' })).toBeChecked();
      expect(within(dialog).getByLabelText('Fuente')).toHaveValue('Consolas');
      expect(within(dialog).getByLabelText('Tamaño')).toHaveValue(14);
      expect((within(dialog).getByLabelText('Ancho') as HTMLInputElement).value).toBe('50');
      expect(within(dialog).getByLabelText('Al iniciar')).toHaveValue('continue');
    });
    expect(screen.getByTestId('status-position')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Ajustes restablecidos.');
    expect(screen.getByRole('tab', { name: 'Sin título' })).toBeInTheDocument();
    expect(await docText()).toBe('texto sin guardar');
    await waitFor(
      () =>
        expect(platform.saveSettings).toHaveBeenCalledWith(
          expect.objectContaining({
            schemaVersion: SCHEMA_VERSION,
            theme: 'system',
            startup: 'continue',
            wordWrap: true,
            lineNumbers: false,
            statusBar: true,
            fontFamily: 'Consolas',
            fontSize: 14,
            previewWidth: 0.5,
          }),
        ),
      { timeout: 1500 },
    );
  });

  it('opens the Windows default apps page from Settings and reports failures as a toast', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    const button = within(dialog).getByRole('button', {
      name: 'Abrir aplicaciones predeterminadas',
    });

    await user.click(button);
    await waitFor(() => expect(platform.openDefaultAppsSettings).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    platform.openDefaultAppsSettings.mockRejectedValueOnce(
      new Error('No se pudo abrir Aplicaciones predeterminadas.'),
    );
    await user.click(button);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'No se pudo abrir Aplicaciones predeterminadas.',
      ),
    );
  });

  it('restores window bounds and persists updated bounds after move events', async () => {
    const savedBounds: WindowState = {
      x: 10,
      y: 20,
      width: 800,
      height: 600,
      maximized: true,
    };
    platform.loadSettings.mockResolvedValue({
      ...DEFAULT_APP_SETTINGS,
      window: savedBounds,
    });
    platform.getWindowBounds.mockResolvedValue({ ...savedBounds });
    await renderApp();

    await waitFor(() => expect(platform.applyWindowBounds).toHaveBeenCalledWith(savedBounds));
    await waitFor(() => expect(windowMovedHandler).not.toBeNull());

    platform.getWindowBounds.mockResolvedValue({
      x: 50,
      y: 60,
      width: 900,
      height: 700,
      maximized: false,
    });
    act(() => windowMovedHandler?.());
    await waitFor(
      () =>
        expect(platform.saveSettings).toHaveBeenCalledWith(
          expect.objectContaining({
            window: { x: 50, y: 60, width: 900, height: 700, maximized: false },
          }),
        ),
      { timeout: 1500 },
    );
  });
});
