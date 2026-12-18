import { FALLBACK_FONTS } from '../editor/fonts';
import type { LineEnding, TextEncoding } from '../files/encodings';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface LoadedDocument {
  path: string;
  text: string;
  encoding: TextEncoding;
  lineEnding: LineEnding;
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
): Promise<void> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('write_document', { path, text, encoding, lineEnding });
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
