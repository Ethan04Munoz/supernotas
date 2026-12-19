import { expect, test, type Page } from '@playwright/test';

interface MockFile {
  path: string;
  text?: string;
  encoding?: string;
  lineEnding?: string;
  error?: { code: string; message: string };
}

interface MockImage {
  markdownPath: string;
  relativePath: string;
  mime: string;
  size?: number;
  base64: string;
  error?: { code: string; message: string };
}

interface MockOptions {
  startupFiles?: string[];
  recents?: string[];
  files?: MockFile[];
  images?: MockImage[];
}

interface MockWrite {
  path: string;
  text: string;
  encoding: string;
  lineEnding: string;
}

interface MockSnapshot {
  writes: MockWrite[];
  recents: string[];
  recentWrites: string[][];
  saveDefaults: Array<string | null>;
  printCalls: number;
  openUrls: string[];
  listenerCount: number;
}

type MockWindow = Window & {
  __mock: {
    openQueue: Array<string[] | null>;
    saveQueue: Array<string | null>;
    emit: (event: string, payload: unknown) => void;
  };
};

function editor(page: Page) {
  return page.getByRole('textbox', { name: 'Editor de texto' });
}

async function docText(page: Page): Promise<string> {
  return (await page.locator('.cm-content .cm-line').allTextContents()).join('\n');
}

async function installTauriMock(page: Page, options: MockOptions = {}) {
  await page.addInitScript((initial: MockOptions) => {
    const state = {
      files: initial.files ?? [],
      images: initial.images ?? [],
      writes: [] as MockWrite[],
      recents: (initial.recents ?? []).slice(),
      recentWrites: [] as string[][],
      openQueue: [] as Array<string[] | null>,
      saveQueue: [] as Array<string | null>,
      saveDefaults: [] as Array<string | null>,
      startupFiles: initial.startupFiles ?? [],
      printCalls: 0,
      openUrls: [] as string[],
      listenerCount: 0,
    };
    const normalize = (value: string) =>
      value
        .trim()
        .replace(/[\\/]+/g, '\\')
        .replace(/\\+$/, '')
        .toLowerCase();

    const callbacks = new Map<number, (value: unknown) => void>();
    const eventHandlers = new Map<number, { event: string; handler: number }>();
    let nextCallbackId = 1000;
    let nextEventId = 1;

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
          case 'startup_files':
            return state.startupFiles.slice();
          case 'plugin:window|is_maximized':
            return false;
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
          case 'plugin:event|unlisten': {
            eventHandlers.delete(Number(args.eventId));
            state.listenerCount = eventHandlers.size;
            return null;
          }
          case 'plugin:dialog|open':
            return state.openQueue.length > 0 ? state.openQueue.shift() : null;
          case 'plugin:dialog|save': {
            const dialogOptions = (args.options ?? {}) as { defaultPath?: string | null };
            const path = state.saveQueue.length > 0 ? state.saveQueue.shift() : null;
            state.saveDefaults.push(dialogOptions.defaultPath ?? null);
            return path;
          }
          case 'read_document': {
            const path = String(args.path);
            const file = state.files.find(
              (candidate) => normalize(candidate.path) === normalize(path),
            );
            if (!file) {
              throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
            }
            if (file.error) throw file.error;
            return {
              path: file.path,
              text: file.text ?? '',
              encoding: file.encoding ?? 'utf-8',
              lineEnding: file.lineEnding ?? 'crlf',
            };
          }
          case 'write_document':
            state.writes.push({
              path: String(args.path),
              text: String(args.text),
              encoding: String(args.encoding),
              lineEnding: String(args.lineEnding),
            });
            return null;
          case 'get_recent_files':
            return state.recents.slice();
          case 'set_recent_files': {
            const files = Array.isArray(args.files) ? (args.files as string[]) : [];
            state.recents = files.slice();
            state.recentWrites.push(state.recents.slice());
            return null;
          }
          case 'read_local_image': {
            const markdownPath = String(args.markdownPath);
            const relativePath = String(args.relativePath);
            const image = state.images.find(
              (candidate) =>
                normalize(candidate.markdownPath) === normalize(markdownPath) &&
                candidate.relativePath === relativePath,
            );
            if (!image) {
              throw { code: 'notFound', message: 'No se encontró la imagen.' };
            }
            if (image.error) throw image.error;
            return {
              mime: image.mime,
              size: image.size ?? 0,
              base64: image.base64,
            };
          }
          case 'plugin:opener|open_url':
            state.openUrls.push(String(args.url));
            return null;
          case 'print_main_window':
            state.printCalls += 1;
            return null;
          default:
            return null;
        }
      },
    };

    const mock = {
      openQueue: state.openQueue,
      saveQueue: state.saveQueue,
      emit(event: string, payload: unknown) {
        for (const [eventId, entry] of Array.from(eventHandlers.entries())) {
          if (entry.event !== event) continue;
          callbacks.get(entry.handler)?.({ event, id: eventId, payload });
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
    (window as unknown as { __mock: typeof mock }).__mock = mock;
    (window as unknown as { __mockState: typeof state }).__mockState = state;
  }, options);
}

async function queueOpen(page: Page, paths: string[] | null) {
  await page.evaluate((value) => {
    (window as unknown as MockWindow).__mock.openQueue.push(value);
  }, paths);
}

async function queueSave(page: Page, path: string | null) {
  await page.evaluate((value) => {
    (window as unknown as MockWindow).__mock.saveQueue.push(value);
  }, path);
}

async function mockSnapshot(page: Page): Promise<MockSnapshot> {
  return page.evaluate(() => {
    const state = (window as unknown as { __mockState: MockSnapshot }).__mockState;
    return {
      writes: state.writes,
      recents: state.recents,
      recentWrites: state.recentWrites,
      saveDefaults: state.saveDefaults,
      printCalls: state.printCalls,
      openUrls: state.openUrls,
      listenerCount: state.listenerCount,
    };
  });
}

async function waitForMockReady(page: Page) {
  await expect(editor(page)).toBeVisible();
  await page.waitForFunction(
    () =>
      ((window as unknown as { __mockState?: { listenerCount: number } }).__mockState
        ?.listenerCount ?? 0) >= 6,
  );
}

test('opens several files, switches encodings and line endings and writes only on Ctrl+S', async ({
  page,
}) => {
  await installTauriMock(page, {
    files: [
      {
        path: 'C:\\notas\\uno.txt',
        text: 'Hola\nniño',
        encoding: 'windows-1252',
        lineEnding: 'crlf',
      },
      {
        path: 'C:\\notas\\dos.txt',
        text: 'uno\ndos',
        encoding: 'utf-8',
        lineEnding: 'lf',
      },
    ],
  });
  await page.goto('/');
  await waitForMockReady(page);

  await queueOpen(page, ['C:\\notas\\uno.txt', 'C:\\notas\\dos.txt']);
  await page.keyboard.press('Control+o');
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(page.getByRole('tab', { name: 'dos.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await docText(page)).toBe('uno\ndos');
  await expect(page.getByTestId('status-encoding')).toHaveText('UTF-8');
  await expect(page.getByTestId('status-line-ending')).toHaveText('LF');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(0);
  expect((await mockSnapshot(page)).writes).toEqual([]);
  expect((await mockSnapshot(page)).recents).toEqual(['C:\\notas\\dos.txt', 'C:\\notas\\uno.txt']);

  await page.getByRole('tab', { name: 'uno.txt', exact: true }).click();
  expect(await docText(page)).toBe('Hola\nniño');
  await expect(page.getByTestId('status-encoding')).toHaveText('ANSI');
  await expect(page.getByTestId('status-line-ending')).toHaveText('CRLF');

  await page.getByRole('button', { name: 'Codificación' }).click();
  await page
    .getByRole('menu', { name: 'Codificación' })
    .getByRole('menuitemradio', { name: 'UTF-16 LE' })
    .click();
  await expect(page.getByTestId('status-encoding')).toHaveText('UTF-16 LE');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);

  await page.getByRole('button', { name: 'Fin de línea' }).click();
  await page
    .getByRole('menu', { name: 'Fin de línea' })
    .getByRole('menuitemradio', { name: 'CR', exact: true })
    .click();
  await expect(page.getByTestId('status-line-ending')).toHaveText('CR');
  expect((await mockSnapshot(page)).writes).toEqual([]);

  await page.keyboard.press('Control+s');
  await expect.poll(() => mockSnapshot(page).then((state) => state.writes.length)).toBe(1);
  expect((await mockSnapshot(page)).writes[0]).toEqual({
    path: 'C:\\notas\\uno.txt',
    text: 'Hola\nniño',
    encoding: 'utf-16le',
    lineEnding: 'cr',
  });
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(0);
  await expect(page.getByTestId('status-encoding')).toHaveText('UTF-16 LE');
  await expect(page.getByTestId('status-line-ending')).toHaveText('CR');
});

test('saves untitled documents with ANSI warnings and offers UTF-8 before writing', async ({
  page,
}) => {
  await installTauriMock(page);
  await page.goto('/');
  await waitForMockReady(page);

  await editor(page).click();
  await page.keyboard.insertText('hola 日本');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);

  await page.getByRole('button', { name: 'Codificación' }).click();
  await page
    .getByRole('menu', { name: 'Codificación' })
    .getByRole('menuitemradio', { name: 'ANSI' })
    .click();
  const encodingDialog = page.getByRole('dialog', { name: 'Codificación ANSI' });
  await expect(encodingDialog).toBeVisible();
  await encodingDialog.getByRole('button', { name: 'Mantener ANSI' }).click();
  await expect(page.getByTestId('status-encoding')).toHaveText('ANSI');

  await queueSave(page, 'C:\\notas\\ansi.txt');
  await page.keyboard.press('Control+s');
  const saveDialog = page.getByRole('dialog', { name: 'Guardar en ANSI' });
  await expect(saveDialog).toBeVisible();
  expect((await mockSnapshot(page)).writes).toEqual([]);
  await saveDialog.getByRole('button', { name: 'Guardar en UTF-8' }).click();

  await expect.poll(() => mockSnapshot(page).then((state) => state.writes.length)).toBe(1);
  const snapshot = await mockSnapshot(page);
  expect(snapshot.writes[0]).toEqual({
    path: 'C:\\notas\\ansi.txt',
    text: 'hola 日本',
    encoding: 'utf-8',
    lineEnding: 'crlf',
  });
  expect(snapshot.saveDefaults).toEqual(['Sin título.txt']);
  await expect(page.getByRole('tab', { name: 'ansi.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByTestId('status-encoding')).toHaveText('UTF-8');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(0);
});

test('blocks Save As over another open tab path', async ({ page }) => {
  await installTauriMock(page, {
    files: [
      { path: 'C:\\notas\\A.txt', text: 'texto A' },
      { path: 'C:\\notas\\B.txt', text: 'texto B' },
    ],
  });
  await page.goto('/');
  await waitForMockReady(page);

  await queueOpen(page, ['C:\\notas\\A.txt']);
  await page.keyboard.press('Control+o');
  await expect(page.getByRole('tab', { name: 'A.txt', exact: true })).toBeVisible();
  await queueOpen(page, ['C:\\notas\\B.txt']);
  await page.keyboard.press('Control+o');
  await expect(page.getByRole('tab', { name: 'B.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await editor(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('!');
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);

  await queueSave(page, 'C:\\notas\\a.TXT');
  await page.keyboard.press('Control+Shift+s');
  const dialog = page.getByRole('dialog', { name: 'Guardar como' });
  await expect(dialog).toContainText('La ruta ya está abierta en otra pestaña («A.txt»).');
  await expect.poll(() => mockSnapshot(page).then((state) => state.writes.length)).toBe(0);
  await expect(page.getByRole('tab', { name: 'B.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await dialog.getByRole('button', { name: 'Aceptar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('tab-dirty-dot')).toHaveCount(1);
});

test('lists recent files, removes missing ones, clears the list and reports open errors', async ({
  page,
}) => {
  await installTauriMock(page, {
    recents: ['C:\\notas\\uno.txt', 'C:\\notas\\perdido.txt'],
    files: [
      { path: 'C:\\notas\\uno.txt', text: 'contenido uno', lineEnding: 'lf' },
      {
        path: 'C:\\notas\\binario.dat',
        error: {
          code: 'binary',
          message: 'El archivo parece binario o no tiene una codificación de texto válida.',
        },
      },
    ],
  });
  await page.goto('/');
  await waitForMockReady(page);

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  let menu = page.getByRole('menu', { name: 'Archivo' });
  await expect(menu.getByRole('menuitem', { name: 'uno.txt', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'perdido.txt', exact: true })).toBeVisible();
  await expect(
    menu.getByRole('menuitem', { name: 'Limpiar lista de recientes', exact: true }),
  ).toBeVisible();

  await menu.getByRole('menuitem', { name: 'perdido.txt', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(
    'El archivo ya no existe y se quitó de la lista de recientes.',
  );
  await expect
    .poll(() => mockSnapshot(page).then((state) => state.recents))
    .toEqual(['C:\\notas\\uno.txt']);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(1);

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  menu = page.getByRole('menu', { name: 'Archivo' });
  await menu.getByRole('menuitem', { name: 'uno.txt', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'uno.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await docText(page)).toBe('contenido uno');
  await expect(page.getByTestId('status-line-ending')).toHaveText('LF');

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  menu = page.getByRole('menu', { name: 'Archivo' });
  await expect(menu.getByRole('menuitem', { name: 'perdido.txt', exact: true })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Limpiar lista de recientes', exact: true }).click();
  await expect.poll(() => mockSnapshot(page).then((state) => state.recents)).toEqual([]);
  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  menu = page.getByRole('menu', { name: 'Archivo' });
  await expect(
    menu.getByRole('menuitem', { name: 'Limpiar lista de recientes', exact: true }),
  ).toHaveCount(0);

  await queueOpen(page, ['C:\\notas\\binario.dat']);
  await page.keyboard.press('Control+o');
  const dialog = page.getByRole('dialog', { name: 'No se pudo abrir el archivo' });
  await expect(dialog).toContainText(
    'binario.dat: El archivo parece binario o no tiene una codificación de texto válida.',
  );
  await dialog.getByRole('button', { name: 'Aceptar' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('tab')).toHaveCount(1);
});

test('opens startup, second-instance and dropped files with a drop overlay', async ({ page }) => {
  await installTauriMock(page, {
    startupFiles: ['C:\\notas\\inicio.txt'],
    files: [
      { path: 'C:\\notas\\inicio.txt', text: 'inicio' },
      { path: 'C:\\notas\\instancia.txt', text: 'instancia' },
      { path: 'C:\\notas\\soltado.txt', text: 'soltado' },
    ],
  });
  await page.goto('/');
  await waitForMockReady(page);

  await expect(page.getByRole('tab', { name: 'inicio.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await docText(page)).toBe('inicio');
  await expect(page.getByRole('tab')).toHaveCount(1);

  await page.evaluate(() => {
    (window as unknown as MockWindow).__mock.emit('second-instance-open', {
      files: ['C:\\notas\\instancia.txt'],
      cwd: 'C:\\notas',
    });
  });
  await expect(page.getByRole('tab', { name: 'instancia.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab')).toHaveCount(2);
  expect(await docText(page)).toBe('instancia');

  await page.evaluate(() => {
    (window as unknown as MockWindow).__mock.emit('tauri://drag-enter', {
      paths: ['C:\\notas\\soltado.txt'],
      position: { x: 120, y: 120 },
    });
  });
  await expect(page.getByTestId('drop-overlay')).toContainText('Suelta los archivos para abrirlos');
  await page.evaluate(() => {
    (window as unknown as MockWindow).__mock.emit('tauri://drag-leave', null);
  });
  await expect(page.getByTestId('drop-overlay')).toHaveCount(0);

  await page.evaluate(() => {
    (window as unknown as MockWindow).__mock.emit('tauri://drag-enter', {
      paths: ['C:\\notas\\soltado.txt'],
      position: { x: 120, y: 120 },
    });
    (window as unknown as MockWindow).__mock.emit('tauri://drag-drop', {
      paths: ['C:\\notas\\soltado.txt'],
      position: { x: 120, y: 120 },
    });
  });
  await expect(page.getByRole('tab', { name: 'soltado.txt', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('tab')).toHaveCount(3);
  expect(await docText(page)).toBe('soltado');
  await expect(page.getByTestId('drop-overlay')).toHaveCount(0);
});

test('prints the full document with the configured font', async ({ page }) => {
  await installTauriMock(page);
  await page.goto('/');
  await waitForMockReady(page);

  await editor(page).click();
  await page.keyboard.type('uno');
  await page.keyboard.press('Enter');
  await page.keyboard.type('dos');

  await page.keyboard.press('Control+p');
  await expect.poll(() => mockSnapshot(page).then((state) => state.printCalls)).toBe(1);
  const printDocument = page.locator('.print-document');
  await expect(printDocument).toHaveText('uno\ndos');
  await expect(printDocument).toHaveCSS('font-size', '14px');
  expect(await printDocument.evaluate((element) => getComputedStyle(element).fontFamily)).toContain(
    'Consolas',
  );

  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  const settings = page.getByRole('dialog', { name: 'Ajustes' });
  await settings.getByLabel('Fuente').selectOption('Courier New');
  await settings.getByLabel('Tamaño').fill('20');
  await page.keyboard.press('Escape');
  await expect(settings).toHaveCount(0);

  await page.keyboard.press('Control+p');
  await expect.poll(() => mockSnapshot(page).then((state) => state.printCalls)).toBe(2);
  await expect(printDocument).toHaveText('uno\ndos');
  await expect(printDocument).toHaveCSS('font-size', '20px');
  expect(await printDocument.evaluate((element) => getComputedStyle(element).fontFamily)).toContain(
    'Courier New',
  );
});

const LOCAL_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('previews Markdown side by side, updates live, resizes, blocks remote images and prints preview', async ({
  page,
}) => {
  const markdown = [
    '# Documento',
    '',
    '- [x] hecha',
    '- [ ] pendiente',
    '',
    '| Columna | Valor |',
    '| --- | --- |',
    '| A | 1 |',
    '',
    '> cita',
    '',
    '~~viejo~~',
    '',
    '```js',
    'const valor = 1;',
    '```',
    '',
    '![local](imagenes/foto.png)',
    '',
    '![falta](imagenes/falta.png)',
    '',
    '![remota](https://example.com/remota.png)',
    '',
    '[externo](https://example.com) y [relativo](otra.md)',
  ].join('\n');

  await installTauriMock(page, {
    files: [
      { path: 'C:\\notas\\plano.txt', text: 'texto plano' },
      { path: 'C:\\notas\\doc.md', text: markdown },
    ],
    images: [
      {
        markdownPath: 'C:\\notas\\doc.md',
        relativePath: 'imagenes/foto.png',
        mime: 'image/png',
        size: 68,
        base64: LOCAL_PNG_BASE64,
      },
    ],
  });
  await page.goto('/');
  await waitForMockReady(page);

  const previewButton = page.getByRole('button', {
    name: 'Vista previa de Markdown',
    exact: true,
  });
  const preview = page.getByTestId('markdown-preview');
  const content = page.getByTestId('markdown-preview-content');

  await expect(previewButton).toBeDisabled();
  await expect(previewButton).toHaveAttribute('title', /solo está disponible para archivos \.md/);
  await page.keyboard.press('Control+Shift+V');
  await expect(preview).toHaveCount(0);

  await queueOpen(page, ['C:\\notas\\plano.txt', 'C:\\notas\\doc.md']);
  await page.keyboard.press('Control+o');
  await expect(page.getByRole('tab')).toHaveCount(2);
  await expect(page.getByRole('tab', { name: 'doc.md', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(previewButton).toBeEnabled();

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  let menu = page.getByRole('menu', { name: 'Archivo' });
  await expect(menu.getByRole('menuitem', { name: 'Imprimir vista previa' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  await page.keyboard.press('Control+Shift+V');
  await expect(preview).toBeVisible();
  await expect(previewButton).toHaveAttribute('aria-pressed', 'true');
  await expect(previewButton).toHaveAttribute('title', 'Ocultar vista previa (Ctrl+Shift+V)');

  await expect(content.getByRole('heading', { name: 'Documento' })).toBeVisible();
  const checkboxes = content.getByRole('checkbox');
  await expect(checkboxes).toHaveCount(2);
  await expect(checkboxes.nth(0)).toBeChecked();
  await expect(checkboxes.nth(0)).toBeDisabled();
  await expect(checkboxes.nth(1)).not.toBeChecked();
  await expect(checkboxes.nth(1)).toBeDisabled();
  await expect(content.locator('table')).toBeVisible();
  await expect(content.locator('blockquote')).toContainText('cita');
  await expect(content.locator('del, s')).toHaveText('viejo');
  await expect(content.locator('pre.markdown-code .hljs-keyword')).not.toHaveCount(0);

  await expect
    .poll(() => content.locator('img.markdown-local-image').getAttribute('src'))
    .toBe(`data:image/png;base64,${LOCAL_PNG_BASE64}`);
  await expect(content.locator('[data-image-status="missing"]')).toContainText(
    'Imagen no disponible: falta',
  );
  await expect(content.locator('[data-image-status="remote"]')).toContainText(
    'Imagen remota no cargada: remota',
  );
  await expect(content.locator('img[src^="http"]')).toHaveCount(0);

  await expect(editor(page)).toBeVisible();
  const workspaceBox = await page.locator('.workspace').boundingBox();
  const previewBox = await preview.boundingBox();
  expect(workspaceBox).not.toBeNull();
  expect(previewBox).not.toBeNull();
  if (workspaceBox && previewBox) {
    expect(previewBox.width / workspaceBox.width).toBeGreaterThan(0.45);
    expect(previewBox.width / workspaceBox.width).toBeLessThan(0.55);
  }

  await editor(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('## Nuevo');
  await expect(content.getByRole('heading', { name: 'Nuevo' })).toBeVisible();
  await expect(editor(page)).toBeVisible();

  const separator = page.getByRole('separator', { name: 'Redimensionar vista previa' });
  await expect(separator).toHaveAttribute('aria-valuenow', '50');
  const dividerBox = await separator.boundingBox();
  expect(dividerBox).not.toBeNull();
  if (dividerBox) {
    const middleY = dividerBox.y + dividerBox.height / 2;
    await page.mouse.move(dividerBox.x + dividerBox.width / 2, middleY);
    await page.mouse.down();
    await page.mouse.move(dividerBox.x + dividerBox.width / 2 - 100, middleY, { steps: 8 });
    await page.mouse.up();
  }
  const draggedValue = Number(await separator.getAttribute('aria-valuenow'));
  expect(draggedValue).toBeGreaterThan(52);
  expect(draggedValue).toBeLessThan(70);

  await separator.focus();
  await page.keyboard.press('Home');
  await expect(separator).toHaveAttribute('aria-valuenow', '25');
  expect(await preview.evaluate((element) => (element as HTMLElement).style.width)).toBe('25%');
  await page.keyboard.press('ArrowLeft');
  await expect(separator).toHaveAttribute('aria-valuenow', '25');
  await page.keyboard.press('ArrowRight');
  await expect(separator).toHaveAttribute('aria-valuenow', '30');
  await page.keyboard.press('End');
  await expect(separator).toHaveAttribute('aria-valuenow', '75');
  await page.keyboard.press('ArrowLeft');
  await expect(separator).toHaveAttribute('aria-valuenow', '70');

  const initialUrl = page.url();
  await content.getByRole('link', { name: 'externo' }).click();
  await expect
    .poll(() => mockSnapshot(page).then((state) => state.openUrls))
    .toEqual(['https://example.com']);
  expect(page.url()).toBe(initialUrl);
  const blockedLink = content.locator('a.markdown-link-blocked');
  await expect(blockedLink).toHaveText('relativo');
  await expect(blockedLink).not.toHaveAttribute('href');

  await page.getByRole('tab', { name: 'plano.txt', exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(previewButton).toBeDisabled();
  await page.keyboard.press('Control+Shift+V');
  await expect(preview).toHaveCount(0);

  await page.getByRole('tab', { name: 'doc.md', exact: true }).click();
  await expect(preview).toBeVisible();
  await expect(previewButton).toBeEnabled();
  await expect(previewButton).toHaveAttribute('aria-pressed', 'true');
  await expect(content.getByRole('heading', { name: 'Nuevo' })).toBeVisible();
  expect(await preview.evaluate((element) => (element as HTMLElement).style.width)).toBe('70%');

  await page.getByRole('menuitem', { name: 'Archivo' }).click();
  menu = page.getByRole('menu', { name: 'Archivo' });
  const printPreview = menu.getByRole('menuitem', { name: 'Imprimir vista previa' });
  await expect(printPreview).toBeEnabled();
  await printPreview.click();
  await expect.poll(() => mockSnapshot(page).then((state) => state.printCalls)).toBe(1);
  const printDocument = page.locator('.print-document.print-document-preview');
  await expect(printDocument).toHaveCount(1);
  await expect(printDocument.locator('h1')).toHaveText('Documento');
  await expect(printDocument.locator('h2')).toHaveText('Nuevo');
  await expect(printDocument.locator('a[href="https://example.com"]')).toHaveText('externo');
  await expect(printDocument.locator('img[src^="http"]')).toHaveCount(0);
});

test('enables the preview immediately when an untitled document is saved as Markdown', async ({
  page,
}) => {
  await installTauriMock(page);
  await page.goto('/');
  await waitForMockReady(page);

  const previewButton = page.getByRole('button', {
    name: 'Vista previa de Markdown',
    exact: true,
  });
  await expect(previewButton).toBeDisabled();
  await editor(page).click();
  await page.keyboard.type('# Borrador');

  await queueSave(page, 'C:\\notas\\borrador.md');
  await page.keyboard.press('Control+s');
  await expect.poll(() => mockSnapshot(page).then((state) => state.writes.length)).toBe(1);
  await expect(page.getByRole('tab', { name: 'borrador.md', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(previewButton).toBeEnabled();

  await previewButton.click();
  await expect(page.getByTestId('markdown-preview')).toBeVisible();
  await expect(
    page.getByTestId('markdown-preview-content').getByRole('heading', { name: 'Borrador' }),
  ).toBeVisible();
  await previewButton.click();
  await expect(page.getByTestId('markdown-preview')).toHaveCount(0);
});
