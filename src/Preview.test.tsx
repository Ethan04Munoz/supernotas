import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LoadedDocument, LocalImage } from './lib/platform';
import type { SessionBundle, SessionFile, SessionTab } from './session/types';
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
  openExternalUrl: vi.fn(),
  pickOpenFiles: vi.fn(),
  pickSaveFile: vi.fn(),
  printWindow: vi.fn(),
  readDocument: vi.fn(),
  readLocalImage: vi.fn(),
  saveDraft: vi.fn(),
  saveSession: vi.fn(),
  saveSettings: vi.fn(),
  setRecentFiles: vi.fn(),
  toggleMaximizeWindow: vi.fn(),
  writeDocument: vi.fn(),
}));

vi.mock('./lib/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/platform')>();
  return {
    ...actual,
    applyWindowBounds: platform.applyWindowBounds,
    clearSession: platform.clearSession,
    closeWindow: platform.closeWindow,
    destroyWindow: platform.destroyWindow,
    getFileFingerprint: platform.getFileFingerprint,
    getRecentFiles: platform.getRecentFiles,
    getStartupFiles: platform.getStartupFiles,
    getWindowBounds: platform.getWindowBounds,
    listSystemFonts: platform.listSystemFonts,
    loadSession: platform.loadSession,
    loadSettings: platform.loadSettings,
    minimizeWindow: platform.minimizeWindow,
    onCloseRequested: platform.onCloseRequested,
    onFileDrop: platform.onFileDrop,
    onSecondInstanceOpen: platform.onSecondInstanceOpen,
    onWindowMoved: platform.onWindowMoved,
    onWindowResized: platform.onWindowResized,
    openExternalUrl: platform.openExternalUrl,
    pickOpenFiles: platform.pickOpenFiles,
    pickSaveFile: platform.pickSaveFile,
    printWindow: platform.printWindow,
    readDocument: platform.readDocument,
    readLocalImage: platform.readLocalImage,
    saveDraft: platform.saveDraft,
    saveSession: platform.saveSession,
    saveSettings: platform.saveSettings,
    setRecentFiles: platform.setRecentFiles,
    toggleMaximizeWindow: platform.toggleMaximizeWindow,
    writeDocument: platform.writeDocument,
  };
});

import App from './App';

const F1 = { modifiedMs: 100, size: 6, hash: 'hash-1' };

function editor() {
  return screen.getByRole('textbox', { name: 'Editor de texto' });
}

function previewButton() {
  return screen.getByRole('button', { name: 'Vista previa de Markdown' });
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

async function openDocument(document: LoadedDocument) {
  platform.pickOpenFiles.mockResolvedValueOnce([document.path]);
  platform.readDocument.mockResolvedValueOnce(document);
  pressShortcut('o', { ctrlKey: true });
  await waitFor(() =>
    expect(
      screen.getAllByRole('tab').find((tab) => tab.getAttribute('aria-selected') === 'true'),
    ).toHaveTextContent(document.path.split(/[\\/]/).pop() ?? ''),
  );
}

function fileDocument(path: string, text: string): LoadedDocument {
  return { path, text, encoding: 'utf-8', lineEnding: 'crlf' };
}

function sessionTab(overrides: Partial<SessionTab> = {}): SessionTab {
  return {
    id: 'tab-1',
    title: 'doc.md',
    path: 'C:\\notas\\doc.md',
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
    previewOpen: true,
    ...overrides,
  };
}

beforeEach(() => {
  for (const mock of Object.values(platform)) mock.mockReset();

  platform.applyWindowBounds.mockResolvedValue(undefined);
  platform.clearSession.mockResolvedValue(undefined);
  platform.closeWindow.mockResolvedValue(undefined);
  platform.destroyWindow.mockResolvedValue(undefined);
  platform.getFileFingerprint.mockResolvedValue(F1);
  platform.getRecentFiles.mockResolvedValue([]);
  platform.getStartupFiles.mockResolvedValue([]);
  platform.getWindowBounds.mockResolvedValue(null);
  platform.listSystemFonts.mockResolvedValue(['Consolas', 'Courier New']);
  platform.loadSession.mockResolvedValue({ session: null, drafts: [] } satisfies SessionBundle);
  platform.loadSettings.mockResolvedValue({ ...DEFAULT_APP_SETTINGS });
  platform.minimizeWindow.mockResolvedValue(undefined);
  platform.onCloseRequested.mockResolvedValue(() => undefined);
  platform.onFileDrop.mockImplementation(async () => () => undefined);
  platform.onSecondInstanceOpen.mockResolvedValue(() => undefined);
  platform.onWindowMoved.mockResolvedValue(() => undefined);
  platform.onWindowResized.mockResolvedValue(() => undefined);
  platform.openExternalUrl.mockResolvedValue(undefined);
  platform.pickOpenFiles.mockResolvedValue([]);
  platform.pickSaveFile.mockResolvedValue(null);
  platform.printWindow.mockResolvedValue(undefined);
  platform.readDocument.mockRejectedValue({
    code: 'notFound',
    message: 'No se encontró el archivo seleccionado.',
  });
  platform.readLocalImage.mockRejectedValue({
    code: 'notFound',
    message: 'No se encontró la imagen.',
  });
  platform.saveDraft.mockResolvedValue(undefined);
  platform.saveSession.mockResolvedValue(undefined);
  platform.saveSettings.mockResolvedValue(undefined);
  platform.setRecentFiles.mockResolvedValue(undefined);
  platform.toggleMaximizeWindow.mockResolvedValue(undefined);
  platform.writeDocument.mockResolvedValue(undefined);
});

describe('Markdown preview integration', () => {
  it('disables preview for plain text, enables it after Save As Markdown and prints only when open', async () => {
    const user = userEvent.setup();
    await renderApp();

    expect(previewButton()).toBeDisabled();
    expect(previewButton()).toHaveAttribute(
      'title',
      'La vista previa solo está disponible para archivos .md, .markdown y .mkd.',
    );
    pressShortcut('v', { ctrlKey: true, shiftKey: true });
    expect(screen.queryByTestId('markdown-preview')).not.toBeInTheDocument();

    await user.click(editor());
    await user.keyboard('# Hola');
    await waitFor(() => expect(screen.getByTestId('tab-dirty-dot')).toBeInTheDocument());

    platform.pickSaveFile.mockResolvedValueOnce('C:\\notas\\doc.md');
    pressShortcut('s', { ctrlKey: true });
    await waitFor(() =>
      expect(platform.writeDocument).toHaveBeenCalledWith(
        'C:\\notas\\doc.md',
        '# Hola',
        'utf-8',
        'crlf',
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'doc.md' })).toHaveAttribute('aria-selected', 'true'),
    );
    await waitFor(() => expect(previewButton()).toBeEnabled());
    expect(previewButton()).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('menuitem', { name: 'Archivo' }));
    let menu = screen.getByRole('menu', { name: 'Archivo' });
    const disabledPrint = within(menu).getByRole('menuitem', { name: 'Imprimir vista previa' });
    expect(disabledPrint).toBeDisabled();
    expect(disabledPrint).toHaveAttribute(
      'title',
      'Activa la vista previa de Markdown para imprimirla.',
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());

    await user.click(previewButton());
    const preview = screen.getByTestId('markdown-preview');
    expect(preview).toBeInTheDocument();
    expect(previewButton()).toHaveAttribute('aria-pressed', 'true');
    expect(previewButton()).toHaveAttribute('title', 'Ocultar vista previa (Ctrl+Shift+V)');
    const content = screen.getByTestId('markdown-preview-content');
    await waitFor(() =>
      expect(within(content).getByRole('heading', { name: 'Hola' })).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('menuitem', { name: 'Archivo' }));
    menu = screen.getByRole('menu', { name: 'Archivo' });
    const printPreview = within(menu).getByRole('menuitem', { name: 'Imprimir vista previa' });
    expect(printPreview).toBeEnabled();
    await user.click(printPreview);
    await waitFor(() => expect(platform.printWindow).toHaveBeenCalledTimes(1));
    const printDocument = document.querySelector('.print-document') as HTMLElement;
    expect(printDocument).not.toBeNull();
    expect(printDocument).toHaveClass('print-document-preview');
    expect(printDocument.querySelector('h1')?.textContent).toBe('Hola');

    await user.click(previewButton());
    expect(screen.queryByTestId('markdown-preview')).not.toBeInTheDocument();
    expect(previewButton()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('tabpanel', { name: 'doc.md' })).toBeInTheDocument();

    pressShortcut('v', { ctrlKey: true, shiftKey: true });
    expect(screen.getByTestId('markdown-preview')).toBeInTheDocument();
    expect(previewButton()).toHaveAttribute('aria-pressed', 'true');
  });

  it('updates live, resizes between 25 and 75 percent, stores width and remembers preview per tab', async () => {
    const user = userEvent.setup();
    await renderApp();
    await openDocument(fileDocument('C:\\notas\\doc.md', '# Uno'));

    await user.click(previewButton());
    const content = () => screen.getByTestId('markdown-preview-content');
    await waitFor(() =>
      expect(within(content()).getByRole('heading', { name: 'Uno' })).toBeInTheDocument(),
    );

    await user.click(editor());
    await user.keyboard('{Control>}{End}{/Control}{Enter}{Enter}# Dos');
    await waitFor(
      () => expect(within(content()).getByRole('heading', { name: 'Dos' })).toBeInTheDocument(),
      { timeout: 1500 },
    );

    const divider = screen.getByRole('separator', { name: 'Redimensionar vista previa' });
    const preview = screen.getByTestId('markdown-preview');
    expect(divider).toHaveAttribute('aria-valuenow', '50');
    expect(preview.style.width).toBe('50%');

    divider.focus();
    await user.keyboard('{ArrowRight}');
    expect(divider).toHaveAttribute('aria-valuenow', '55');
    expect(preview.style.width).toBe('55%');
    await user.keyboard('{ArrowLeft}');
    expect(divider).toHaveAttribute('aria-valuenow', '50');
    await user.keyboard('{Home}');
    expect(divider).toHaveAttribute('aria-valuenow', '25');
    expect(preview.style.width).toBe('25%');
    await user.keyboard('{ArrowLeft}');
    expect(divider).toHaveAttribute('aria-valuenow', '25');
    await user.keyboard('{End}');
    expect(divider).toHaveAttribute('aria-valuenow', '75');
    expect(preview.style.width).toBe('75%');
    await user.keyboard('{ArrowRight}');
    expect(divider).toHaveAttribute('aria-valuenow', '75');

    await user.click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    const range = within(dialog).getByLabelText('Ancho') as HTMLInputElement;
    expect(range.value).toBe('75');
    expect(within(dialog).getByTestId('settings-preview-width-value')).toHaveTextContent('75 %');
    fireEvent.change(range, { target: { value: '60' } });
    expect(range.value).toBe('60');
    expect(within(dialog).getByTestId('settings-preview-width-value')).toHaveTextContent('60 %');
    expect(divider).toHaveAttribute('aria-valuenow', '60');
    expect(preview.style.width).toBe('60%');
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    await waitFor(
      () =>
        expect(platform.saveSettings).toHaveBeenCalledWith(
          expect.objectContaining({ previewWidth: 0.6, schemaVersion: SCHEMA_VERSION }),
        ),
      { timeout: 1500 },
    );

    await openDocument(fileDocument('C:\\notas\\nota.txt', 'texto'));
    expect(screen.queryByTestId('markdown-preview')).not.toBeInTheDocument();
    expect(previewButton()).toBeDisabled();
    pressShortcut('v', { ctrlKey: true, shiftKey: true });
    expect(screen.queryByTestId('markdown-preview')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'doc.md' }));
    await waitFor(() => expect(previewButton()).toBeEnabled());
    expect(await screen.findByTestId('markdown-preview')).toBeInTheDocument();
    expect(previewButton()).toHaveAttribute('aria-pressed', 'true');
    await waitFor(
      () => expect(within(content()).getByRole('heading', { name: 'Dos' })).toBeInTheDocument(),
      { timeout: 1500 },
    );
    expect(screen.getByTestId('markdown-preview').style.width).toBe('60%');
  });

  it('restores preview state and width, loads local images and opens external links safely', async () => {
    const text = [
      '# Restaurado',
      '',
      '![foto](imagenes/foto.png)',
      '',
      '[enlace](https://example.com)',
    ].join('\n');
    const session: SessionFile = {
      schemaVersion: SCHEMA_VERSION,
      tabs: [sessionTab()],
      activeTabId: 'tab-1',
      nextTabNumber: 2,
    };
    platform.loadSettings.mockResolvedValue({ ...DEFAULT_APP_SETTINGS, previewWidth: 0.7 });
    platform.loadSession.mockResolvedValue({
      session,
      drafts: [{ tabId: 'tab-1', text }],
    } satisfies SessionBundle);
    platform.readDocument.mockResolvedValueOnce({
      ...fileDocument('C:\\notas\\doc.md', text),
      fingerprint: F1,
    });
    platform.readLocalImage.mockResolvedValue({
      mime: 'image/png',
      size: 3,
      base64: 'QUJD',
    } satisfies LocalImage);

    await renderApp();

    await waitFor(() => expect(previewButton()).toBeEnabled());
    expect(previewButton()).toHaveAttribute('aria-pressed', 'true');
    const preview = screen.getByTestId('markdown-preview');
    expect(preview.style.width).toBe('70%');

    const content = await screen.findByTestId('markdown-preview-content');
    await waitFor(() =>
      expect(within(content).getByRole('heading', { name: 'Restaurado' })).toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(platform.readLocalImage).toHaveBeenCalledWith(
        'C:\\notas\\doc.md',
        'imagenes/foto.png',
      ),
    );
    await waitFor(() => {
      const image = content.querySelector<HTMLImageElement>('img.markdown-local-image');
      expect(image?.getAttribute('src')).toBe('data:image/png;base64,QUJD');
    });

    const link = content.querySelector<HTMLAnchorElement>('a[href="https://example.com"]');
    expect(link).not.toBeNull();
    expect(fireEvent.click(link as HTMLAnchorElement)).toBe(false);
    expect(platform.openExternalUrl).toHaveBeenCalledWith('https://example.com');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Ajustes' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    expect((within(dialog).getByLabelText('Ancho') as HTMLInputElement).value).toBe('70');
    expect(within(dialog).getByTestId('settings-preview-width-value')).toHaveTextContent('70 %');
  });
});
