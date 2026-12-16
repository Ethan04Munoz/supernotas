export type ThemePreference = 'light' | 'dark' | 'system';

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

export async function pickSaveFile(): Promise<string | null> {
  if (!isTauriRuntime()) throw new Error(DESKTOP_ONLY_MESSAGE);
  const { save } = await import('@tauri-apps/plugin-dialog');
  return save({
    title: 'Guardar como',
    defaultPath: 'prueba-fase-0.txt',
    filters: [{ name: 'Archivos de texto', extensions: ['txt', 'md'] }],
  });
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
