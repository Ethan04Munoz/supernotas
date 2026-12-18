import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FileDropHandlers, LoadedDocument, SecondInstancePayload } from './lib/platform';

const platform = vi.hoisted(() => ({
  listSystemFonts: vi.fn(),
  minimizeWindow: vi.fn(),
  toggleMaximizeWindow: vi.fn(),
  closeWindow: vi.fn(),
  getStartupFiles: vi.fn(),
  pickOpenFiles: vi.fn(),
  pickSaveFile: vi.fn(),
  readDocument: vi.fn(),
  writeDocument: vi.fn(),
  getRecentFiles: vi.fn(),
  setRecentFiles: vi.fn(),
  printWindow: vi.fn(),
  onSecondInstanceOpen: vi.fn(),
  onFileDrop: vi.fn(),
}));

vi.mock('./lib/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/platform')>();
  return {
    ...actual,
    listSystemFonts: platform.listSystemFonts,
    minimizeWindow: platform.minimizeWindow,
    toggleMaximizeWindow: platform.toggleMaximizeWindow,
    closeWindow: platform.closeWindow,
    getStartupFiles: platform.getStartupFiles,
    pickOpenFiles: platform.pickOpenFiles,
    pickSaveFile: platform.pickSaveFile,
    readDocument: platform.readDocument,
    writeDocument: platform.writeDocument,
    getRecentFiles: platform.getRecentFiles,
    setRecentFiles: platform.setRecentFiles,
    printWindow: platform.printWindow,
    onSecondInstanceOpen: platform.onSecondInstanceOpen,
    onFileDrop: platform.onFileDrop,
  };
});

import App from './App';

let dropHandlers: FileDropHandlers | null = null;
let secondInstanceHandler: ((payload: SecondInstancePayload) => void) | null = null;

function editor() {
  return screen.getByRole('textbox', { name: 'Editor de texto' });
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
  await waitFor(() => expect(platform.getRecentFiles).toHaveBeenCalled());
  await settle();
  return view;
}

function fileDocument(
  path: string,
  text: string,
  overrides: Partial<LoadedDocument> = {},
): LoadedDocument {
  return {
    path,
    text,
    encoding: 'utf-8',
    lineEnding: 'crlf',
    ...overrides,
  };
}

async function openSelectedFiles(paths: string[], documents: LoadedDocument[]) {
  platform.pickOpenFiles.mockResolvedValueOnce(paths);
  platform.readDocument.mockImplementation(async (path: string) => {
    const document = documents.find((candidate) => candidate.path === path);
    if (!document) throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
    return document;
  });
  pressShortcut('o', { ctrlKey: true });
}

beforeEach(() => {
  for (const mock of Object.values(platform)) mock.mockReset();
  dropHandlers = null;
  secondInstanceHandler = null;

  platform.listSystemFonts.mockResolvedValue(['Consolas', 'Courier New']);
  platform.minimizeWindow.mockResolvedValue(undefined);
  platform.toggleMaximizeWindow.mockResolvedValue(undefined);
  platform.closeWindow.mockResolvedValue(undefined);
  platform.getStartupFiles.mockResolvedValue([]);
  platform.pickOpenFiles.mockResolvedValue([]);
  platform.pickSaveFile.mockResolvedValue(null);
  platform.readDocument.mockRejectedValue(new Error('readDocument no configurado'));
  platform.writeDocument.mockResolvedValue(undefined);
  platform.getRecentFiles.mockResolvedValue([]);
  platform.setRecentFiles.mockResolvedValue(undefined);
  platform.printWindow.mockResolvedValue(undefined);
  platform.onFileDrop.mockImplementation(async (handlers: FileDropHandlers) => {
    dropHandlers = handlers;
    return () => undefined;
  });
  platform.onSecondInstanceOpen.mockImplementation(
    async (handler: (payload: SecondInstancePayload) => void) => {
      secondInstanceHandler = handler;
      return () => undefined;
    },
  );
});

describe('files and documents', () => {
  it('opens a file into the blank tab with detected encoding and line ending without writing', async () => {
    platform.getRecentFiles.mockResolvedValue(['C:\\notas\\Viejo.txt']);
    await renderApp();

    const loaded = fileDocument('C:\\notas\\Nota.txt', 'Hola\nniño', {
      encoding: 'windows-1252',
      lineEnding: 'crlf',
    });
    await openSelectedFiles(['C:\\notas\\Nota.txt'], [loaded]);

    const tab = await screen.findByRole('tab', { name: 'Nota.txt' });
    await waitFor(() => expect(tab).toHaveAttribute('aria-selected', 'true'));
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(await docText()).toBe('Hola\nniño');
    expect(screen.getByTestId('status-encoding')).toHaveTextContent('ANSI');
    expect(screen.getByTestId('status-line-ending')).toHaveTextContent('CRLF');
    expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();
    expect(tab).toHaveAttribute('title', 'C:\\notas\\Nota.txt');
    expect(platform.readDocument).toHaveBeenCalledWith('C:\\notas\\Nota.txt');
    expect(platform.writeDocument).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(platform.setRecentFiles).toHaveBeenLastCalledWith([
        'C:\\notas\\Nota.txt',
        'C:\\notas\\Viejo.txt',
      ]),
    );
  });

  it('activates an already-open file instead of duplicating tabs', async () => {
    await renderApp();
    const loaded = fileDocument('C:\\notas\\A.txt', 'contenido A');
    await openSelectedFiles(['C:\\notas\\A.txt'], [loaded]);
    await screen.findByRole('tab', { name: 'A.txt' });

    pressShortcut('n', { ctrlKey: true });
    await screen.findByRole('tab', { name: 'Sin título 2' });
    expect(screen.getAllByRole('tab')).toHaveLength(2);

    platform.pickOpenFiles.mockResolvedValueOnce(['c:/notas/a.txt']);
    pressShortcut('o', { ctrlKey: true });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'A.txt' })).toHaveAttribute('aria-selected', 'true'),
    );
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(platform.readDocument).toHaveBeenCalledTimes(1);
  });

  it('shows a clear error dialog for binary files without creating tabs', async () => {
    const user = userEvent.setup();
    await renderApp();
    platform.pickOpenFiles.mockResolvedValueOnce(['C:\\notas\\datos.bin']);
    platform.readDocument.mockRejectedValueOnce({
      code: 'binary',
      message: 'El archivo parece binario o no tiene una codificación de texto válida.',
    });

    pressShortcut('o', { ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'No se pudo abrir el archivo' });
    expect(dialog).toHaveTextContent(
      'datos.bin: El archivo parece binario o no tiene una codificación de texto válida.',
    );
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(platform.setRecentFiles).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('saves untitled tabs explicitly, updates the title, clears modifications and reuses the path', async () => {
    const user = userEvent.setup();
    await renderApp();

    await user.click(editor());
    await user.keyboard('hola');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\Sin título.txt');
    pressShortcut('s', { ctrlKey: true });

    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\Sin título.txt',
        'hola',
        'utf-8',
        'crlf',
      ),
    );
    expect(platform.pickSaveFile).toHaveBeenCalledWith('Sin título.txt');
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Sin título.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(platform.setRecentFiles).toHaveBeenLastCalledWith(['C:\\notas\\Sin título.txt']),
    );

    await waitFor(() => expect(editor()).toHaveFocus());
    await user.keyboard('{End}!');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());
    platform.pickSaveFile.mockClear();

    pressShortcut('s', { ctrlKey: true });
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenLastCalledWith(
        'C:\\notas\\Sin título.txt',
        'hola!',
        'utf-8',
        'crlf',
      ),
    );
    expect(platform.pickSaveFile).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument());
  });

  it('marks encoding and line-ending changes as modifications and saves them on request', async () => {
    const user = userEvent.setup();
    await renderApp();
    await openSelectedFiles(
      ['C:\\notas\\Nota.txt'],
      [fileDocument('C:\\notas\\Nota.txt', 'uno\ndos', { lineEnding: 'crlf' })],
    );
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Nota.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('uno\ndos');
    expect(screen.getByTestId('status-encoding')).toHaveTextContent('UTF-8');
    expect(screen.getByTestId('status-line-ending')).toHaveTextContent('CRLF');

    await user.click(screen.getByRole('button', { name: 'Codificación' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Codificación' })).getByRole('menuitemradio', {
        name: 'UTF-16 LE',
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('status-encoding')).toHaveTextContent('UTF-16 LE'),
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());
    expect(platform.writeDocument).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Fin de línea' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Fin de línea' })).getByRole('menuitemradio', {
        name: 'LF',
      }),
    );
    await waitFor(() => expect(screen.getByTestId('status-line-ending')).toHaveTextContent('LF'));

    pressShortcut('s', { ctrlKey: true });
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\Nota.txt',
        'uno\ndos',
        'utf-16le',
        'lf',
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument());
    expect(screen.getByTestId('status-encoding')).toHaveTextContent('UTF-16 LE');
    expect(screen.getByTestId('status-line-ending')).toHaveTextContent('LF');

    // Menus support keyboard navigation and Escape restores focus to their button.
    const encodingButton = screen.getByRole('button', { name: 'Codificación' });
    await user.click(encodingButton);
    expect(
      within(screen.getByRole('menu', { name: 'Codificación' })).getByRole('menuitemradio', {
        name: 'UTF-16 LE',
      }),
    ).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(
      within(screen.getByRole('menu', { name: 'Codificación' })).getByRole('menuitemradio', {
        name: 'UTF-16 BE',
      }),
    ).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(encodingButton).toHaveFocus();
    expect(screen.getByTestId('status-encoding')).toHaveTextContent('UTF-16 LE');
  });

  it('blocks Save As onto a path already open in another tab', async () => {
    const user = userEvent.setup();
    await renderApp();
    await openSelectedFiles(['C:\\notas\\A.txt'], [fileDocument('C:\\notas\\A.txt', 'texto A')]);
    await screen.findByRole('tab', { name: 'A.txt' });

    await openSelectedFiles(['C:\\notas\\B.txt'], [fileDocument('C:\\notas\\B.txt', 'texto B')]);
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'B.txt' })).toHaveAttribute('aria-selected', 'true'),
    );
    await user.click(editor());
    await user.keyboard('!');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\a.TXT');
    pressShortcut('s', { ctrlKey: true, shiftKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Guardar como' });
    expect(dialog).toHaveTextContent('La ruta ya está abierta en otra pestaña («A.txt»).');
    expect(platform.pickSaveFile).toHaveBeenCalledWith('C:\\notas\\B.txt');
    expect(platform.writeDocument).not.toHaveBeenCalled();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'B.txt' })).toHaveAttribute('aria-selected', 'true');

    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument();
  });

  it('warns about unrepresentable ANSI characters and offers UTF-8 before saving', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(editor());
    await user.keyboard('hola 日本');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Codificación' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Codificación' })).getByRole('menuitemradio', {
        name: 'ANSI',
      }),
    );

    const encodingDialog = await screen.findByRole('dialog', { name: 'Codificación ANSI' });
    expect(encodingDialog).toHaveTextContent('no se pueden representar en ANSI');
    await user.click(within(encodingDialog).getByRole('button', { name: 'Mantener ANSI' }));
    await waitFor(() => expect(screen.getByTestId('status-encoding')).toHaveTextContent('ANSI'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\ansi.txt');
    pressShortcut('s', { ctrlKey: true });
    const saveDialog = await screen.findByRole('dialog', { name: 'Guardar en ANSI' });
    expect(saveDialog).toHaveTextContent('Guárdalo como UTF-8 para no perder datos.');
    expect(platform.writeDocument).not.toHaveBeenCalled();

    await user.click(within(saveDialog).getByRole('button', { name: 'Guardar en UTF-8' }));
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\ansi.txt',
        'hola 日本',
        'utf-8',
        'crlf',
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'ansi.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(screen.getByTestId('status-encoding')).toHaveTextContent('UTF-8');
    expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Codificación' }));
    await user.click(
      within(screen.getByRole('menu', { name: 'Codificación' })).getByRole('menuitemradio', {
        name: 'ANSI',
      }),
    );
    const secondDialog = await screen.findByRole('dialog', { name: 'Codificación ANSI' });
    await user.click(within(secondDialog).getByRole('button', { name: 'Usar UTF-8' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('status-encoding')).toHaveTextContent('UTF-8');
    expect(screen.queryByTestId('tab-dirty-dot')).not.toBeInTheDocument();
  });

  it('lists recent files, opens them, removes missing ones and clears the list', async () => {
    const user = userEvent.setup();
    platform.getRecentFiles.mockResolvedValue(['C:\\notas\\uno.txt', 'C:\\notas\\dos.txt']);
    platform.readDocument.mockImplementation(async (path: string) => {
      if (path === 'C:\\notas\\uno.txt')
        return fileDocument(path, 'contenido uno', { lineEnding: 'lf' });
      throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
    });
    await renderApp();

    await user.click(screen.getByRole('menuitem', { name: 'Archivo' }));
    let menu = screen.getByRole('menu', { name: 'Archivo' });
    expect(within(menu).getByRole('menuitem', { name: 'uno.txt' })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: 'dos.txt' })).toBeInTheDocument();
    expect(
      within(menu).getByRole('menuitem', { name: 'Limpiar lista de recientes' }),
    ).toBeInTheDocument();

    await user.click(within(menu).getByRole('menuitem', { name: 'uno.txt' }));
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'uno.txt' })).toHaveAttribute('aria-selected', 'true'),
    );
    expect(await docText()).toBe('contenido uno');
    expect(screen.getByTestId('status-line-ending')).toHaveTextContent('LF');
    await waitFor(() =>
      expect(platform.setRecentFiles).toHaveBeenLastCalledWith([
        'C:\\notas\\uno.txt',
        'C:\\notas\\dos.txt',
      ]),
    );

    await user.click(screen.getByRole('menuitem', { name: 'Archivo' }));
    menu = screen.getByRole('menu', { name: 'Archivo' });
    await user.click(within(menu).getByRole('menuitem', { name: 'dos.txt' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'El archivo ya no existe y se quitó de la lista de recientes.',
      ),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    await waitFor(() =>
      expect(platform.setRecentFiles).toHaveBeenLastCalledWith(['C:\\notas\\uno.txt']),
    );

    await user.click(screen.getByRole('menuitem', { name: 'Archivo' }));
    menu = screen.getByRole('menu', { name: 'Archivo' });
    expect(within(menu).queryByRole('menuitem', { name: 'dos.txt' })).not.toBeInTheDocument();
    await user.click(within(menu).getByRole('menuitem', { name: 'Limpiar lista de recientes' }));
    await waitFor(() => expect(platform.setRecentFiles).toHaveBeenLastCalledWith([]));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(screen.getByRole('menuitem', { name: 'Archivo' }));
    menu = screen.getByRole('menu', { name: 'Archivo' });
    expect(within(menu).queryByRole('menuitem', { name: 'uno.txt' })).not.toBeInTheDocument();
    expect(
      within(menu).queryByRole('menuitem', { name: 'Limpiar lista de recientes' }),
    ).not.toBeInTheDocument();
  });

  it('opens files dropped onto the window and shows a drop overlay while dragging', async () => {
    await renderApp();
    await waitFor(() => expect(dropHandlers).not.toBeNull());

    act(() => dropHandlers?.onEnter(['C:\\notas\\soltado.txt']));
    const overlay = screen.getByTestId('drop-overlay');
    expect(overlay).toHaveTextContent('Suelta los archivos para abrirlos');
    act(() => dropHandlers?.onLeave());
    expect(screen.queryByTestId('drop-overlay')).not.toBeInTheDocument();

    act(() => dropHandlers?.onEnter(['C:\\notas\\soltado.txt']));
    platform.readDocument.mockResolvedValueOnce(
      fileDocument('C:\\notas\\soltado.txt', 'texto soltado'),
    );
    act(() => dropHandlers?.onDrop(['C:\\notas\\soltado.txt']));
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'soltado.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('texto soltado');
    expect(screen.queryByTestId('drop-overlay')).not.toBeInTheDocument();
  });

  it('opens startup files and files received from a second instance', async () => {
    platform.getStartupFiles.mockResolvedValue(['C:\\notas\\inicio.txt']);
    platform.readDocument.mockImplementation(async (path: string) => {
      if (path === 'C:\\notas\\inicio.txt') return fileDocument(path, 'inicio');
      if (path === 'C:\\notas\\instancia.txt') return fileDocument(path, 'instancia');
      throw { code: 'notFound', message: 'No se encontró el archivo seleccionado.' };
    });
    await renderApp();
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'inicio.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(await docText()).toBe('inicio');
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    await waitFor(() => expect(secondInstanceHandler).not.toBeNull());

    act(() => {
      secondInstanceHandler?.({ files: ['C:\\notas\\instancia.txt'], cwd: 'C:\\notas' });
    });
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'instancia.txt' })).toHaveAttribute(
        'aria-selected',
        'true',
      ),
    );
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(await docText()).toBe('instancia');
  });

  it('prints the full plain text with the configured font and reports print errors', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(editor());
    await user.keyboard('uno{Enter}dos');

    pressShortcut('p', { ctrlKey: true });
    await waitFor(() => expect(platform.printWindow).toHaveBeenCalledTimes(1));
    let printDocument = document.querySelector('.print-document') as HTMLElement;
    expect(printDocument).not.toBeNull();
    expect(printDocument).toHaveAttribute('aria-hidden', 'true');
    expect(printDocument.textContent).toBe('uno\ndos');
    expect(printDocument.style.fontFamily).toContain('Consolas');
    expect(printDocument.style.fontSize).toBe('14px');

    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const settings = screen.getByRole('dialog', { name: 'Ajustes' });
    await user.selectOptions(within(settings).getByLabelText('Fuente'), 'Courier New');
    fireEvent.change(within(settings).getByLabelText('Tamaño'), { target: { value: '20' } });
    await user.keyboard('{Escape}');

    pressShortcut('p', { ctrlKey: true });
    await waitFor(() => expect(platform.printWindow).toHaveBeenCalledTimes(2));
    printDocument = document.querySelector('.print-document') as HTMLElement;
    expect(printDocument.textContent).toBe('uno\ndos');
    expect(printDocument.style.fontFamily).toContain('Courier New');
    expect(printDocument.style.fontSize).toBe('20px');

    platform.printWindow.mockRejectedValueOnce(new Error('Impresión no disponible'));
    pressShortcut('p', { ctrlKey: true });
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Impresión no disponible'),
    );
  });
});
