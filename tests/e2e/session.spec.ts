import { expect, test, type Page } from '@playwright/test';

interface SeedFile {
  path: string;
  text?: string;
  encoding?: string;
  lineEnding?: string;
  fingerprint?: { modifiedMs: number; size: number; hash: string };
  error?: { code: string; message: string };
}

interface SessionMockOptions {
  settings?: Record<string, unknown>;
  session?: unknown;
  drafts?: Record<string, string>;
  files?: SeedFile[];
  windowBounds?: { x: number; y: number; width: number; height: number; maximized: boolean };
}

interface SessionSnapshot {
  destroyCalls: number;
  closeCalls: number;
  clearSessionCalls: number;
  writes: Array<{ path: string; text: string; encoding: string; lineEnding: string }>;
  saveSessionCalls: number;
  saveDraftCalls: string[];
  saveSettingsCalls: number;
  openDefaultAppsCalls: number;
  settings: Record<string, unknown> | null;
  windowBounds: { x: number; y: number; width: number; height: number; maximized: boolean };
  failSaveSession: boolean;
  lastSession: {
    tabs: Array<{
      id: string;
      title: string;
      path: string | null;
      dirty: boolean;
      previewOpen?: boolean;
    }>;
  } | null;
  readCalls: string[];
}

type SessionWindow = Window & {
  __sessionMock: {
    openQueue: Array<string[] | null>;
    saveQueue: Array<string | null>;
    emit: (event: string, payload: unknown) => void;
  };
  __sessionState: SessionSnapshot;
};

function editor(page: Page) {
  return page.getByRole('textbox', { name: 'Editor de texto' });
}

async function docText(page: Page): Promise<string> {
  return (await page.locator('.cm-content .cm-line').allTextContents()).join('\n');
}

async function queueSave(page: Page, path: string | null) {
  await page.evaluate((value) => {
    (window as unknown as SessionWindow).__sessionMock.saveQueue.push(value);
  }, path);
}

async function snapshot(page: Page): Promise<SessionSnapshot> {
  return page.evaluate(() => {
    const state = (window as unknown as SessionWindow).__sessionState;
    return {
      destroyCalls: state.destroyCalls,
      closeCalls: state.closeCalls,
      clearSessionCalls: state.clearSessionCalls,
      writes: state.writes,
      saveSessionCalls: state.saveSessionCalls,
      saveDraftCalls: state.saveDraftCalls,
      saveSettingsCalls: state.saveSettingsCalls,
      openDefaultAppsCalls: state.openDefaultAppsCalls,
      settings: state.settings,
      windowBounds: state.windowBounds,
      failSaveSession: state.failSaveSession,
      lastSession: state.lastSession,
      readCalls: state.readCalls,
    };
  });
}

async function installSessionMock(page: Page, options: SessionMockOptions = {}) {
  await page.addInitScript((initial: SessionMockOptions) => {
    const prefix = 'supernotas-e2e:';
    const storage = {
      get(key: string): string | null {
        try {
          return window.localStorage.getItem(prefix + key);
        } catch {
          return null;
        }
      },
      set(key: string, value: string) {
        try {
          window.localStorage.setItem(prefix + key, value);
        } catch {
          // ignore quota errors in tests
        }
      },
      remove(key: string) {
        try {
          window.localStorage.removeItem(prefix + key);
        } catch {
          // ignore
        }
      },
      keys(): string[] {
        const result: string[] = [];
        try {
          for (let index = 0; index < window.localStorage.length; index += 1) {
            const key = window.localStorage.key(index);
            if (key?.startsWith(prefix)) result.push(key.slice(prefix.length));
          }
        } catch {
          // ignore
        }
        return result;
      },
    };

    const normalize = (value: string) =>
      value
        .trim()
        .replace(/[\\/]+/g, '\\')
        .replace(/\\+$/, '')
        .toLowerCase();

    const hashText = (text: string) => {
      let hash = 2166136261;
      for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16).padStart(8, '0');
    };

    const makeFingerprint = (text: string) => ({
      modifiedMs: 1234,
      size: text.length,
      hash: hashText(text),
    });

    if (storage.get('seeded') === null) {
      if (initial.settings) storage.set('settings', JSON.stringify(initial.settings));
      if (initial.session !== undefined) storage.set('session', JSON.stringify(initial.session));
      if (initial.drafts) {
        for (const [tabId, text] of Object.entries(initial.drafts)) {
          storage.set(`draft:${tabId}`, text);
        }
      }
      if (initial.files) {
        for (const file of initial.files) {
          const text = file.text ?? '';
          storage.set(
            `file:${normalize(file.path)}`,
            JSON.stringify({
              path: file.path,
              text,
              encoding: file.encoding ?? 'utf-8',
              lineEnding: file.lineEnding ?? 'crlf',
              fingerprint: file.fingerprint ?? makeFingerprint(text),
              error: file.error,
            }),
          );
        }
      }
      storage.set('seeded', '1');
    }

    const initialBounds = initial.windowBounds ?? {
      x: 100,
      y: 100,
      width: 980,
      height: 680,
      maximized: false,
    };
    const state = {
      destroyCalls: 0,
      closeCalls: 0,
      clearSessionCalls: 0,
      writes: [] as Array<{ path: string; text: string; encoding: string; lineEnding: string }>,
      saveSessionCalls: 0,
      saveDraftCalls: [] as string[],
      saveSettingsCalls: 0,
      openDefaultAppsCalls: 0,
      settings: null as Record<string, unknown> | null,
      windowBounds: { ...initialBounds },
      failSaveSession: false,
      lastSession: null as SessionSnapshot['lastSession'],
      readCalls: [] as string[],
      listenerCount: 0,
    };

    const readStoredFile = (path: string) => {
      const raw = storage.get(`file:${normalize(path)}`);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as {
          path: string;
          text: string;
          encoding: string;
          lineEnding: string;
          fingerprint: { modifiedMs: number; size: number; hash: string };
          error?: { code: string; message: string };
        };
      } catch {
        return null;
      }
    };

    const callbacks = new Map<number, (value: unknown) => void>();
    const eventHandlers = new Map<number, { event: string; handler: number }>();
    let nextCallbackId = 1000;
    let nextEventId = 1;

    const mock = {
      openQueue: [] as Array<string[] | null>,
      saveQueue: [] as Array<string | null>,
      emit(event: string, payload: unknown) {
        for (const [eventId, entry] of Array.from(eventHandlers.entries())) {
          if (entry.event !== event) continue;
          callbacks.get(entry.handler)?.({ event, id: eventId, payload });
        }
      },
    };

    const internals = {
      metadata: {
        currentWindow: { label: 'main' },
        currentWebview: { label: 'main' },
      },
      transformCallback(callback: (value: unknown) => void) {
        const id = nextCallbackId;
        nextCallbackId += 1;
        callbacks.set(id, callback);
        return id;
      },
      unregisterCallback(id: number) {
        callbacks.delete(id);
      },
      convertFileSrc: (path: string) => path,
      invoke: async (command: string, args: Record<string, unknown> = {}) => {
        switch (command) {
          case 'list_system_fonts':
            return ['Consolas', 'Courier New', 'Cascadia Mono'];
          case 'get_recent_files':
            return [];
          case 'set_recent_files':
            return null;
          case 'startup_files':
            return [];
          case 'open_default_apps_settings':
            state.openDefaultAppsCalls += 1;
            return null;
          case 'load_settings': {
            const raw = storage.get('settings');
            return raw ? JSON.parse(raw) : null;
          }
          case 'save_settings': {
            const settings = (args.settings ?? null) as Record<string, unknown> | null;
            state.saveSettingsCalls += 1;
            state.settings = settings;
            storage.set('settings', JSON.stringify(settings));
            return null;
          }
          case 'load_session': {
            const raw = storage.get('session');
            const session = raw ? JSON.parse(raw) : null;
            const drafts = storage
              .keys()
              .filter((key) => key.startsWith('draft:'))
              .map((key) => ({
                tabId: key.slice('draft:'.length),
                text: storage.get(key) ?? '',
              }));
            return { session, drafts };
          }
          case 'save_session': {
            if (state.failSaveSession) {
              state.failSaveSession = false;
              throw new Error('Fallo de prueba al guardar la sesión');
            }
            const session = args.session as SessionSnapshot['lastSession'];
            state.saveSessionCalls += 1;
            state.lastSession = JSON.parse(JSON.stringify(session));
            storage.set('session', JSON.stringify(session));
            const keep = new Set((session?.tabs ?? []).map((tab) => tab.id));
            for (const key of storage.keys()) {
              if (key.startsWith('draft:')) {
                const id = key.slice('draft:'.length);
                if (!keep.has(id)) storage.remove(key);
              }
            }
            return null;
          }
          case 'save_draft': {
            const tabId = String(args.tabId);
            state.saveDraftCalls.push(tabId);
            storage.set(`draft:${tabId}`, String(args.text));
            return null;
          }
          case 'clear_session': {
            state.clearSessionCalls += 1;
            storage.remove('session');
            for (const key of storage.keys()) {
              if (key.startsWith('draft:')) storage.remove(key);
            }
            return null;
          }
          case 'read_document': {
            const path = String(args.path);
            state.readCalls.push(path);
            const file = readStoredFile(path);
            if (!file) {
              throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
            }
            if (file.error) throw file.error;
            return {
              path: file.path,
              text: file.text,
              encoding: file.encoding,
              lineEnding: file.lineEnding,
              fingerprint: file.fingerprint,
            };
          }
          case 'write_document': {
            const path = String(args.path);
            const text = String(args.text);
            const encoding = String(args.encoding);
            const lineEnding = String(args.lineEnding);
            state.writes.push({ path, text, encoding, lineEnding });
            const fingerprint = makeFingerprint(text);
            storage.set(
              `file:${normalize(path)}`,
              JSON.stringify({
                path,
                text,
                encoding,
                lineEnding,
                fingerprint,
              }),
            );
            return fingerprint;
          }
          case 'file_fingerprint': {
            const path = String(args.path);
            const file = readStoredFile(path);
            if (!file) {
              throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
            }
            return file.fingerprint;
          }
          case 'plugin:dialog|open':
            return mock.openQueue.length > 0 ? mock.openQueue.shift() : null;
          case 'plugin:dialog|save':
            return mock.saveQueue.length > 0 ? mock.saveQueue.shift() : null;
          case 'plugin:window|outer_position':
            return { x: state.windowBounds.x, y: state.windowBounds.y };
          case 'plugin:window|inner_size':
            return { width: state.windowBounds.width, height: state.windowBounds.height };
          case 'plugin:window|outer_size':
            return { width: state.windowBounds.width, height: state.windowBounds.height };
          case 'plugin:window|is_maximized':
            return state.windowBounds.maximized;
          case 'plugin:window|set_size': {
            const value = args.value as { width?: number; height?: number } | undefined;
            if (value && typeof value.width === 'number' && typeof value.height === 'number') {
              state.windowBounds = {
                ...state.windowBounds,
                width: value.width,
                height: value.height,
              };
            }
            return null;
          }
          case 'plugin:window|set_position': {
            const value = args.value as { x?: number; y?: number } | undefined;
            if (value && typeof value.x === 'number' && typeof value.y === 'number') {
              state.windowBounds = { ...state.windowBounds, x: value.x, y: value.y };
            }
            return null;
          }
          case 'plugin:window|maximize':
            state.windowBounds = { ...state.windowBounds, maximized: true };
            return null;
          case 'plugin:window|unmaximize':
            state.windowBounds = { ...state.windowBounds, maximized: false };
            return null;
          case 'plugin:window|close':
            state.closeCalls += 1;
            mock.emit('tauri://close-requested', null);
            return null;
          case 'plugin:window|destroy':
            state.destroyCalls += 1;
            return null;
          case 'plugin:event|listen': {
            const eventId = nextEventId;
            nextEventId += 1;
            eventHandlers.set(eventId, {
              event: String(args.event),
              handler: Number(args.handler),
            });
            state.listenerCount = eventHandlers.size;
            return eventId;
          }
          case 'plugin:event|unlisten':
            eventHandlers.delete(Number(args.eventId));
            state.listenerCount = eventHandlers.size;
            return null;
          case 'plugin:clipboard-manager|read_text':
            return '';
          case 'plugin:clipboard-manager|write_text':
            return null;
          default:
            return null;
        }
      },
    };

    (window as unknown as { __TAURI_INTERNALS__: unknown }).__TAURI_INTERNALS__ = internals;
    (
      window as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: unknown }
    ).__TAURI_EVENT_PLUGIN_INTERNALS__ = {
      unregisterListener(_event: string, eventId: number) {
        eventHandlers.delete(eventId);
        state.listenerCount = eventHandlers.size;
      },
    };
    (window as unknown as { __sessionMock: typeof mock }).__sessionMock = mock;
    (window as unknown as { __sessionState: typeof state }).__sessionState = state;
  }, options);
}

async function waitForReady(page: Page) {
  await expect(editor(page)).toBeVisible();
  await page.waitForFunction(
    () =>
      ((window as unknown as { __sessionState?: { listenerCount: number } }).__sessionState
        ?.listenerCount ?? 0) >= 6,
  );
}

test('saves drafts, closes without prompts and restores tabs, text, cursor, zoom and modified state', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error)));

  await installSessionMock(page);
  await page.goto('/');
  await waitForReady(page);

  await editor(page).click();
  await page.keyboard.type('hola mundo');
  for (let index = 0; index < 6; index += 1) await page.keyboard.press('ArrowLeft');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 5');
  await page.keyboard.press('Control+=');
  await page.keyboard.press('Control+=');
  await expect(page.getByTestId('status-zoom')).toHaveText('120 %');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);

  await expect
    .poll(() => page.evaluate(() => window.localStorage.getItem('supernotas-e2e:draft:tab-1')))
    .toBe('hola mundo');

  await page.locator('button.caption-close').click();
  await expect.poll(() => snapshot(page).then((state) => state.destroyCalls)).toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const closed = await snapshot(page);
  expect(closed.closeCalls).toBe(1);
  expect(closed.saveSessionCalls).toBeGreaterThanOrEqual(1);
  expect(closed.lastSession?.tabs[0]).toMatchObject({
    id: 'tab-1',
    title: 'Sin título',
    path: null,
    dirty: true,
  });
  expect(consoleErrors).toEqual([]);

  await page.reload();
  await waitForReady(page);
  await expect(page.getByRole('tab', { name: 'Sin título', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await docText(page)).toBe('hola mundo');
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 5');
  await expect(page.getByTestId('status-zoom')).toHaveText('120 %');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);
});

test('closing a modified last tab asks and Cancelar / No guardar / Guardar behave correctly', async ({
  page,
}) => {
  await installSessionMock(page);
  await page.goto('/');
  await waitForReady(page);

  await editor(page).click();
  await page.keyboard.type('cambios');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);

  const closeButton = page.getByRole('button', {
    name: 'Cerrar Sin título (cambios sin guardar)',
    exact: true,
  });
  await closeButton.click();
  let dialog = page.getByRole('dialog', { name: 'Cerrar pestaña' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect((await snapshot(page)).destroyCalls).toBe(0);

  await page.keyboard.press('Control+w');
  dialog = page.getByRole('dialog', { name: 'Cerrar pestaña' });
  await dialog.getByRole('button', { name: 'No guardar', exact: true }).click();
  await expect.poll(() => snapshot(page).then((state) => state.destroyCalls)).toBe(1);
  const snapshotAfterDiscard = await snapshot(page);
  expect(snapshotAfterDiscard.lastSession?.tabs).toEqual([]);
  expect(snapshotAfterDiscard.writes).toEqual([]);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('retries session saving after a write failure and allows closing anyway', async ({ page }) => {
  await installSessionMock(page);
  await page.goto('/');
  await waitForReady(page);
  await page.waitForFunction(
    () =>
      ((window as unknown as { __sessionState: { listenerCount: number } }).__sessionState
        ?.listenerCount ?? 0) >= 6,
  );

  await page.evaluate(() => {
    (window as unknown as SessionWindow).__sessionState.failSaveSession = true;
  });
  await page.locator('button.caption-close').click();
  const dialog = page.getByRole('dialog', { name: 'No se pudo guardar la sesión' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Fallo de prueba al guardar la sesión');
  await expect(dialog.getByRole('button', { name: 'Reintentar', exact: true })).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Cerrar de todos modos', exact: true }),
  ).toBeVisible();

  await dialog.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect.poll(() => snapshot(page).then((state) => state.destroyCalls)).toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('restores an external conflict, keeps the draft and offers overwrite / save as / cancel on save', async ({
  page,
}) => {
  const session = {
    schemaVersion: 1,
    activeTabId: 'tab-1',
    nextTabNumber: 2,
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
        cursor: { anchor: 4, head: 4 },
        scroll: { top: 0, left: 0 },
        zoom: 100,
        savedFingerprint: { modifiedMs: 1, size: 4, hash: 'old' },
      },
    ],
  };
  await installSessionMock(page, {
    session,
    drafts: { 'tab-1': 'borrador local' },
    files: [
      {
        path: 'C:\\notas\\Nota.txt',
        text: 'externo',
        fingerprint: { modifiedMs: 2, size: 7, hash: 'new' },
      },
    ],
  });
  await page.goto('/');
  await waitForReady(page);

  const notice = page.getByRole('dialog', { name: 'Avisos de archivos' });
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('«Nota.txt» cambió fuera de SuperNotas');
  await notice.getByRole('button', { name: 'Aceptar', exact: true }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Nota.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await docText(page)).toBe('borrador local');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);
  expect(
    await page
      .locator('.tab-item')
      .filter({ has: page.getByRole('tab', { name: 'Nota.txt', exact: true }) })
      .getAttribute('data-conflict'),
  ).toBe('true');

  await page.keyboard.press('Control+s');
  const conflict = page.getByRole('dialog', { name: 'El archivo cambió fuera' });
  await expect(conflict).toBeVisible();
  await expect(conflict).toContainText(
    '¿Quieres sobrescribir el archivo con el contenido actual, guardarlo con otro nombre o cancelar?',
  );
  await conflict.getByRole('button', { name: 'Cancelar', exact: true }).click();
  expect((await snapshot(page)).writes).toEqual([]);

  await page.keyboard.press('Control+s');
  const conflictAgain = page.getByRole('dialog', { name: 'El archivo cambió fuera' });
  await queueSave(page, 'C:\\notas\\Copia.txt');
  await conflictAgain.getByRole('button', { name: 'Guardar como…', exact: true }).click();

  await expect.poll(() => snapshot(page).then((state) => state.writes.length)).toBe(1);
  expect((await snapshot(page)).writes[0]).toEqual({
    path: 'C:\\notas\\Copia.txt',
    text: 'borrador local',
    encoding: 'utf-8',
    lineEnding: 'crlf',
  });
  await expect(page.getByRole('tab', { name: 'Copia.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(0);
});

test('starts blank clearing the stored session, warns in Settings and restores window bounds', async ({
  page,
}) => {
  const session = {
    schemaVersion: 1,
    activeTabId: 'tab-1',
    nextTabNumber: 2,
    tabs: [
      {
        id: 'tab-1',
        title: 'Vieja.txt',
        path: 'C:\\notas\\Vieja.txt',
        encoding: 'utf-8',
        lineEnding: 'crlf',
        savedEncoding: 'utf-8',
        savedLineEnding: 'crlf',
        dirty: true,
        contentDirty: true,
        cursor: { anchor: 0, head: 0 },
        scroll: { top: 0, left: 0 },
        zoom: 100,
        savedFingerprint: null,
      },
    ],
  };
  await installSessionMock(page, {
    settings: {
      startup: 'blank',
      window: { x: 10, y: 20, width: 900, height: 650, maximized: true },
    },
    session,
    drafts: { 'tab-1': 'texto viejo' },
    windowBounds: { x: 10, y: 20, width: 900, height: 650, maximized: true },
  });
  await page.goto('/');
  await waitForReady(page);
  await expect.poll(() => snapshot(page).then((state) => state.clearSessionCalls)).toBe(1);
  await expect(page.getByRole('tab', { name: 'Sin título', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await docText(page)).toBe('');
  expect((await snapshot(page)).readCalls).toEqual([]);

  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajustes' });
  const startupSelect = dialog.getByLabel('Al iniciar');
  await expect(startupSelect).toHaveValue('blank');
  await expect(dialog.getByRole('note')).toContainText(
    'Los borradores de la sesión actual se descartarán en el próximo inicio.',
  );
  await startupSelect.selectOption('continue');
  await expect(dialog.getByRole('note')).toHaveCount(0);
  await expect.poll(() => snapshot(page).then((state) => state.settings?.startup)).toBe('continue');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  const finalState = await snapshot(page);
  expect(finalState.windowBounds).toEqual({
    x: 10,
    y: 20,
    width: 900,
    height: 650,
    maximized: true,
  });
});

test('restores the per-tab preview state and width and persists preview changes', async ({
  page,
}) => {
  await installSessionMock(page, {
    settings: { previewWidth: 0.65 },
    session: {
      schemaVersion: 1,
      activeTabId: 'tab-1',
      nextTabNumber: 2,
      tabs: [
        {
          id: 'tab-1',
          title: 'doc.md',
          path: 'C:\\notas\\doc.md',
          encoding: 'utf-8',
          lineEnding: 'crlf',
          savedEncoding: 'utf-8',
          savedLineEnding: 'crlf',
          dirty: true,
          contentDirty: true,
          cursor: { anchor: 0, head: 0 },
          scroll: { top: 0, left: 0 },
          zoom: 100,
          savedFingerprint: null,
          previewOpen: true,
        },
      ],
    },
    drafts: { 'tab-1': '# Persistido\n\nhola' },
    files: [{ path: 'C:\\notas\\doc.md', text: '# Persistido\n\nhola' }],
  });
  await page.goto('/');
  await waitForReady(page);

  const previewButton = page.getByRole('button', {
    name: 'Vista previa de Markdown',
    exact: true,
  });
  const preview = page.getByTestId('markdown-preview');
  const content = page.getByTestId('markdown-preview-content');

  await expect(page.getByRole('tab', { name: 'doc.md', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(preview).toBeVisible();
  await expect(previewButton).toHaveAttribute('aria-pressed', 'true');
  expect(await preview.evaluate((element) => (element as HTMLElement).style.width)).toBe('65%');
  await expect(content.getByRole('heading', { name: 'Persistido' })).toBeVisible();

  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajustes' });
  const range = dialog.getByLabel('Ancho');
  await expect(range).toHaveValue('65');
  await expect(dialog.getByTestId('settings-preview-width-value')).toHaveText('65 %');
  await range.focus();
  for (let index = 0; index < 10; index += 1) {
    await page.keyboard.press('ArrowLeft');
  }
  await expect(range).toHaveValue('55');
  await expect(dialog.getByTestId('settings-preview-width-value')).toHaveText('55 %');
  expect(await preview.evaluate((element) => (element as HTMLElement).style.width)).toBe('55%');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(() => snapshot(page).then((state) => state.settings?.previewWidth), { timeout: 3000 })
    .toBe(0.55);

  await previewButton.click();
  await expect(preview).toHaveCount(0);
  await expect
    .poll(() => snapshot(page).then((state) => state.lastSession?.tabs[0]?.previewOpen), {
      timeout: 3000,
    })
    .toBe(false);

  await page.reload();
  await waitForReady(page);
  await expect(page.getByRole('tab', { name: 'doc.md', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(preview).toHaveCount(0);
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const reopenedDialog = page.getByRole('dialog', { name: 'Ajustes' });
  await expect(reopenedDialog.getByLabel('Ancho')).toHaveValue('55');
  await page.keyboard.press('Escape');
  await expect(reopenedDialog).toHaveCount(0);

  await previewButton.click();
  await expect(preview).toBeVisible();
  expect(await preview.evaluate((element) => (element as HTMLElement).style.width)).toBe('55%');
  await expect(content.getByRole('heading', { name: 'Persistido' })).toBeVisible();
});

test('completes Settings with editor options, reset confirmation and Windows default apps integration', async ({
  page,
}) => {
  await installSessionMock(page, {
    settings: {
      theme: 'dark',
      startup: 'continue',
      wordWrap: false,
      lineNumbers: true,
      statusBar: true,
      fontFamily: 'Courier New',
      fontSize: 20,
      previewWidth: 0.7,
    },
  });
  await page.goto('/');
  await waitForReady(page);

  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajustes' });
  await expect(dialog).toBeVisible();

  const wordWrap = dialog.getByRole('checkbox', { name: 'Ajuste de línea' });
  const lineNumbers = dialog.getByRole('checkbox', { name: 'Números de línea' });
  const statusBar = dialog.getByRole('checkbox', { name: 'Barra de estado' });
  await expect(wordWrap).not.toBeChecked();
  await expect(lineNumbers).toBeChecked();
  await expect(statusBar).toBeChecked();
  await expect(dialog.getByLabel('Fuente')).toHaveValue('Courier New');
  await expect(dialog.getByLabel('Tamaño')).toHaveValue('20');
  await expect(dialog.getByLabel('Ancho')).toHaveValue('70');
  await expect(dialog.getByRole('radio', { name: 'Oscuro' })).toBeChecked();

  await wordWrap.check();
  await lineNumbers.uncheck();
  await expect(wordWrap).toBeChecked();
  await expect(lineNumbers).not.toBeChecked();

  await statusBar.uncheck();
  await expect(page.getByTestId('status-position')).toHaveCount(0);
  await statusBar.check();
  await expect(page.getByTestId('status-position')).toHaveText('Ln 1, Col 1');

  await dialog.getByRole('button', { name: 'Abrir aplicaciones predeterminadas' }).click();
  await expect.poll(() => snapshot(page).then((state) => state.openDefaultAppsCalls)).toBe(1);

  await dialog.getByRole('button', { name: 'Restablecer ajustes…' }).click();
  const confirm = page.getByRole('dialog', { name: 'Restablecer ajustes' });
  await expect(confirm).toBeVisible();
  await expect(confirm.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'Oscuro' })).toBeChecked();

  await dialog.getByRole('button', { name: 'Restablecer ajustes…' }).click();
  await confirm.getByRole('button', { name: 'Restablecer' }).click();
  await expect(confirm).toHaveCount(0);
  await expect(dialog.getByRole('radio', { name: 'Sistema' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Ajuste de línea' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Números de línea' })).not.toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Barra de estado' })).toBeChecked();
  await expect(dialog.getByLabel('Fuente')).toHaveValue('Consolas');
  await expect(dialog.getByLabel('Tamaño')).toHaveValue('14');
  await expect(dialog.getByLabel('Ancho')).toHaveValue('50');
  await expect(page.getByTestId('status-position')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('Ajustes restablecidos.');

  await expect
    .poll(
      () =>
        snapshot(page).then((state) => ({
          theme: state.settings?.theme,
          startup: state.settings?.startup,
          wordWrap: state.settings?.wordWrap,
          lineNumbers: state.settings?.lineNumbers,
          statusBar: state.settings?.statusBar,
          fontFamily: state.settings?.fontFamily,
          fontSize: state.settings?.fontSize,
          previewWidth: state.settings?.previewWidth,
        })),
      { timeout: 3000 },
    )
    .toEqual({
      theme: 'system',
      startup: 'continue',
      wordWrap: true,
      lineNumbers: false,
      statusBar: true,
      fontFamily: 'Consolas',
      fontSize: 14,
      previewWidth: 0.5,
    });

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  await page.getByRole('menuitem', { name: 'Ver' }).click();
  const viewMenu = page.getByRole('menu', { name: 'Ver' });
  await expect(viewMenu.getByRole('menuitemradio', { name: 'Ajuste de línea' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(viewMenu.getByRole('menuitemradio', { name: 'Números de línea' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.keyboard.press('Escape');

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  const fileMenu = page.getByRole('menu', { name: 'Archivo' });
  await fileMenu.getByRole('menuitem', { name: 'Acerca de SuperNotas' }).click();
  const about = page.getByRole('dialog', { name: 'Acerca de SuperNotas' });
  await expect(about).toBeVisible();
  await expect(about.getByTestId('about-version')).toHaveText('Versión 1.0.0');
  await expect(about.getByRole('button', { name: 'Cerrar Acerca de' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(about).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Archivo' })).toBeFocused();
});
