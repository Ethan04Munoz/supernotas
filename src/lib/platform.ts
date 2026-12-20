import { FALLBACK_FONTS } from '../editor/fonts';
import type { LineEnding, TextEncoding } from '../files/encodings';
import type { FileFingerprint } from '../files/fingerprint';
import { isAllowedExternalUrl } from '../markdown/urls';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type SessionBundle,
  type SessionFile,
  type WindowState,
} from '../session/types';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface LocalImage {
  mime: string;
  size: number;
  base64: string;
}

export interface LoadedDocument {
  path: string;
  text: string;
  encoding: TextEncoding;
  lineEnding: LineEnding;
  fingerprint?: FileFingerprint;
}

export type ResizeDirection =
  'East' | 'North' | 'NorthEast' | 'NorthWest' | 'South' | 'SouthEast' | 'SouthWest' | 'West';

export type Unlisten = () => void;

export interface SecondInstancePayload {
  files: string[];
  cwd: string;
}

export interface FileDropHandlers {
  onEnter: (paths: string[]) => void;
  onLeave: () => void;
  onDrop: (paths: string[]) => void;
}

const DESKTOP_ONLY_MESSAGE =
  'Esta función solo está disponible dentro de la aplicación de escritorio.';

/** Tauri injects `__TAURI_INTERNALS__` into the webview at runtime. */
export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().toggleMaximize();
}

export async function closeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

export async function destroyWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().destroy();
}

export async function onCloseRequested(handler: () => void): Promise<Unlisten> {
  if (!isTauriRuntime()) return () => undefined;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().onCloseRequested((event) => {
    event.preventDefault();
    handler();
  });
}

export async function getWindowBounds(): Promise<WindowState | null> {
  if (!isTauriRuntime()) return null;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const windowHandle = getCurrentWindow();
  const [position, size, maximized] = await Promise.all([
    windowHandle.outerPosition(),
    windowHandle.innerSize(),
    windowHandle.isMaximized(),
  ]);
  return { x: position.x, y: position.y, width: size.width, height: size.height, maximized };
}

export async function applyWindowBounds(state: WindowState): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow, PhysicalPosition, PhysicalSize } =
    await import('@tauri-apps/api/window');
  const windowHandle = getCurrentWindow();
  const maximizedNow = await windowHandle.isMaximized().catch(() => false);
  if (maximizedNow) await windowHandle.unmaximize();
  await windowHandle.setSize(new PhysicalSize(state.width, state.height));
  await windowHandle.setPosition(new PhysicalPosition(state.x, state.y));
  if (state.maximized) await windowHandle.maximize();
}

export async function isWindowMaximized(): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().isMaximized();
}

export async function onWindowResized(handler: () => void): Promise<Unlisten> {
  if (!isTauriRuntime()) return () => undefined;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().onResized(() => handler());
}

export async function onWindowMoved(handler: () => void): Promise<Unlisten> {
  if (!isTauriRuntime()) return () => undefined;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().onMoved(() => handler());
}

export async function startWindowResize(direction: ResizeDirection): Promise<void> {
  if (!isTauriRuntime()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startResizeDragging(direction);
}

export async function getStartupFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('startup_files');
}

export async function pickOpenFiles(): Promise<string[]> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selection = await open({
    title: 'Abrir archivos',
    multiple: true,
    directory: false,
  });

  if (selection === null) return [];
  return Array.isArray(selection) ? selection : [selection];
}

export async function pickSaveFile(defaultPath = 'Sin título.txt'): Promise<string | null> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { save } = await import('@tauri-apps/plugin-dialog');
  return save({
    title: 'Guardar como',
    defaultPath,
    filters: [
      { name: 'Documento de texto', extensions: ['txt'] },
      { name: 'Markdown', extensions: ['md', 'markdown', 'mkd'] },
      { name: 'Todos los archivos', extensions: ['*'] },
    ],
  });
}

export async function readDocument(path: string): Promise<LoadedDocument> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<LoadedDocument>('read_document', { path });
}

export async function writeDocument(
  path: string,
  text: string,
  encoding: TextEncoding,
  lineEnding: LineEnding,
): Promise<FileFingerprint | undefined> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<FileFingerprint>('write_document', { path, text, encoding, lineEnding });
}

export async function getFileFingerprint(path: string): Promise<FileFingerprint> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<FileFingerprint>('file_fingerprint', { path });
}

export async function readLocalImage(
  markdownPath: string,
  relativePath: string,
): Promise<LocalImage> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<LocalImage>('read_local_image', { markdownPath, relativePath });
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!isAllowedExternalUrl(url)) {
    throw new Error('El enlace no tiene un protocolo permitido.');
  }
  if (isTauriRuntime()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
    return;
  }
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function loadSession(): Promise<SessionBundle> {
  if (!isTauriRuntime()) return { session: null, drafts: [] };
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<SessionBundle>('load_session');
}

export async function saveDraft(tabId: string, text: string): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('save_draft', { tabId, text });
}

export async function saveSession(session: SessionFile): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('save_session', { session });
}

export async function clearSession(): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('clear_session');
}

export async function loadSettings(): Promise<AppSettings> {
  if (!isTauriRuntime()) return { ...DEFAULT_APP_SETTINGS };
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<AppSettings>('load_settings');
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('save_settings', { settings });
}

export async function getRecentFiles(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('get_recent_files');
}

export async function setRecentFiles(files: string[]): Promise<void> {
  if (!isTauriRuntime()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_recent_files', { files });
}

export async function printWindow(): Promise<void> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('print_main_window');
}

export async function openDefaultAppsSettings(): Promise<void> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('open_default_apps_settings');
}

export async function onSecondInstanceOpen(
  handler: (payload: SecondInstancePayload) => void,
): Promise<Unlisten> {
  if (!isTauriRuntime()) return () => undefined;
  const { listen } = await import('@tauri-apps/api/event');
  return listen<SecondInstancePayload>('second-instance-open', (event) => handler(event.payload));
}

export async function onFileDrop(handlers: FileDropHandlers): Promise<Unlisten> {
  if (!isTauriRuntime()) return () => undefined;
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  return getCurrentWebview().onDragDropEvent((event) => {
    const payload = event.payload;

    if (payload.type === 'enter') {
      handlers.onEnter(payload.paths);
    } else if (payload.type === 'leave') {
      handlers.onLeave();
    } else if (payload.type === 'drop') {
      handlers.onDrop(payload.paths);
    }
  });
}

export async function readClipboardText(): Promise<string> {
  if (isTauriRuntime()) {
    const { readText } = await import('@tauri-apps/plugin-clipboard-manager');
    return readText();
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
    return navigator.clipboard.readText();
  }

  return '';
}

export async function writeClipboardText(text: string): Promise<void> {
  if (isTauriRuntime()) {
    const { writeText } = await import('@tauri-apps/plugin-clipboard-manager');
    await writeText(text);
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  throw new Error('El portapapeles no está disponible en este entorno.');
}

export async function listSystemFonts(): Promise<string[]> {
  if (!isTauriRuntime()) return FALLBACK_FONTS;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('list_system_fonts');
}
