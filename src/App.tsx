import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Text } from '@codemirror/state';
import { COMMANDS, type CommandId, type ResolvedCommand } from './app/commands';
import { AboutDialog } from './components/AboutDialog';
import { MessageDialog, type MessageDialogAction } from './components/MessageDialog';
import { MarkdownPreview } from './components/MarkdownPreview';
import { MenuBar } from './components/MenuBar';
import { PreviewDivider } from './components/PreviewDivider';
import { ResizeHandles } from './components/ResizeHandles';
import { SettingsDialog } from './components/SettingsDialog';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { Toast } from './components/Toast';
import { DropIcon } from './components/icons';
import type { EditorMenuCommand } from './components/EditorContextMenu';
import { EditorPane, type EditorPaneHandle, type EditorSettings } from './editor/EditorPane';
import {
  clampZoom,
  DEFAULT_FONT_FAMILY,
  DEFAULT_FONT_SIZE,
  DEFAULT_ZOOM,
  FALLBACK_FONTS,
  ZOOM_STEP,
} from './editor/fonts';
import { EMPTY_EDITOR_STATUS, type EditorStatus } from './editor/status';
import { canEncodeWindows1252, type LineEnding, type TextEncoding } from './files/encodings';
import { fileErrorCode, fileErrorMessage } from './files/errors';
import { sameFingerprint, type FileFingerprint } from './files/fingerprint';
import {
  addRecentFile,
  areSamePath,
  fileTitleFromPath,
  removeRecentFile,
  sanitizeRecentFiles,
  suggestedSavePath,
} from './files/paths';
import { isMarkdownPath, PREVIEW_DISABLED_REASON } from './markdown/paths';
import { useAppShortcuts } from './hooks/useAppShortcuts';
import { useMaximizedWindow } from './hooks/useMaximizedWindow';
import { useResolvedTheme } from './hooks/useResolvedTheme';
import {
  applyWindowBounds,
  clearSession,
  closeWindow,
  destroyWindow,
  getFileFingerprint,
  getRecentFiles,
  getStartupFiles,
  getWindowBounds,
  listSystemFonts,
  loadSession,
  loadSettings,
  minimizeWindow,
  onCloseRequested,
  onFileDrop,
  onSecondInstanceOpen,
  onWindowMoved,
  onWindowResized,
  openDefaultAppsSettings,
  pickOpenFiles,
  pickSaveFile,
  printWindow,
  readDocument,
  saveDraft,
  saveSession,
  saveSettings,
  setRecentFiles,
  toggleMaximizeWindow,
  writeDocument,
  type ThemePreference,
  type Unlisten,
} from './lib/platform';
import { restoreSession, type RestoredSession } from './session/restore';
import { buildSessionFile } from './session/snapshot';
import {
  clampPreviewWidth,
  DEFAULT_APP_SETTINGS,
  DEFAULT_PREVIEW_WIDTH,
  normalizeSettings,
  SCHEMA_VERSION,
  type AppSettings,
  type SessionBundle,
  type SessionFile,
  type StartupMode,
  type WindowState,
} from './session/types';
import { createInitialTabsState, getActiveTab, tabsReducer } from './state/tabs';

const AVAILABLE_COMMANDS = new Set<CommandId>(
  Object.values(COMMANDS)
    .filter((command) => command.phase <= 6)
    .map((command) => command.id),
);

const EDITOR_COMMANDS: Partial<Record<CommandId, EditorMenuCommand>> = {
  'edit.undo': 'undo',
  'edit.redo': 'redo',
  'edit.cut': 'cut',
  'edit.copy': 'copy',
  'edit.paste': 'paste',
  'edit.delete': 'delete',
  'edit.selectAll': 'selectAll',
};

const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  wordWrap: true,
  lineNumbers: false,
  statusBar: true,
  fontFamily: DEFAULT_FONT_FAMILY,
  fontSize: DEFAULT_FONT_SIZE,
};

interface DialogActionDefinition {
  label: string;
  value: string;
  primary?: boolean;
}

interface DialogRequest {
  title: string;
  message: string;
  actions: DialogActionDefinition[];
  cancelValue?: string;
}

interface MessageDialogState {
  title: string;
  message: string;
  actions: MessageDialogAction[];
  onClose: () => void;
}

interface PrintJobText {
  id: number;
  mode: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
}

interface PrintJobPreview {
  id: number;
  mode: 'preview';
  html: string;
}

type PrintJob = PrintJobText | PrintJobPreview;

interface ClosedTabEntry {
  path: string;
}

interface SaveResult {
  outcome: 'saved' | 'cancelled' | 'failed';
  path?: string;
}

const TOAST_DURATION_MS = 2600;
const SESSION_DEBOUNCE_MS = 500;
const SETTINGS_DEBOUNCE_MS = 300;
const MAX_CLOSED_TABS = 10;

export default function App() {
  const [tabsState, dispatch] = useReducer(tabsReducer, undefined, createInitialTabsState);
  const [theme, setTheme] = useState<ThemePreference>('system');
  const [startupMode, setStartupMode] = useState<StartupMode>('continue');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(DEFAULT_EDITOR_SETTINGS);
  const [tabZoom, setTabZoom] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<EditorStatus>(EMPTY_EDITOR_STATUS);
  const [fonts, setFonts] = useState<string[]>(FALLBACK_FONTS);
  const [recentFiles, setRecentFilesState] = useState<string[]>([]);
  const [messageDialog, setMessageDialog] = useState<MessageDialogState | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);
  const [closedTabs, setClosedTabs] = useState<ClosedTabEntry[]>([]);
  const [settingsReady, setSettingsReady] = useState(false);
  const [bootReady, setBootReady] = useState(false);
  const [windowState, setWindowState] = useState<WindowState | null>(null);
  const [previewWidth, setPreviewWidth] = useState(DEFAULT_PREVIEW_WIDTH);
  const [previewSource, setPreviewSource] = useState({ tabId: '', text: '' });
  const [previewHtml, setPreviewHtml] = useState('');

  const toastCounterRef = useRef(0);
  const printCounterRef = useRef(0);
  const fileBusyRef = useRef(false);
  const closeInProgressRef = useRef(false);
  const editorRef = useRef<EditorPaneHandle>(null);
  const tabsStateRef = useRef(tabsState);
  const recentFilesRef = useRef(recentFiles);
  const editorSettingsRef = useRef(editorSettings);
  const themeRef = useRef(theme);
  const startupModeRef = useRef(startupMode);
  const windowStateRef = useRef<WindowState | null>(windowState);
  const previewWidthRef = useRef(previewWidth);
  const tabZoomRef = useRef(tabZoom);
  const closedTabsRef = useRef<ClosedTabEntry[]>(closedTabs);
  const openPathsRef = useRef<(paths: string[], source?: 'recent' | 'other') => Promise<void>>(
    async () => undefined,
  );
  const performCloseRef = useRef<(options?: { emptySession?: boolean }) => Promise<void>>(
    async () => undefined,
  );
  const dialogResolveRef = useRef<((value: string) => void) | null>(null);

  const settingsReadyRef = useRef(false);
  const skipInitialSettingsSaveRef = useRef(false);
  const settingsTimerRef = useRef<number | null>(null);
  const settingsSaveChainRef = useRef<Promise<void>>(Promise.resolve());

  const sessionBootDoneRef = useRef(false);
  const bootReadyRef = useRef(false);
  const pendingPathsRef = useRef<string[]>([]);
  const sessionTimerRef = useRef<number | null>(null);
  const sessionSaveChainRef = useRef<Promise<void>>(Promise.resolve());
  const draftVersionsRef = useRef(new Map<string, number>());
  const draftSavedVersionsRef = useRef(new Map<string, number>());
  const draftLoadRevisionsRef = useRef(new Map<string, number>());
  const prevSessionTabsRef = useRef<{ ids: string[]; activeTabId: string }>({
    ids: [],
    activeTabId: '',
  });

  const resolvedTheme = useResolvedTheme(theme);
  const maximized = useMaximizedWindow();

  useEffect(() => {
    tabsStateRef.current = tabsState;
  }, [tabsState]);

  useEffect(() => {
    recentFilesRef.current = recentFiles;
  }, [recentFiles]);

  useEffect(() => {
    editorSettingsRef.current = editorSettings;
  }, [editorSettings]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    startupModeRef.current = startupMode;
  }, [startupMode]);

  useEffect(() => {
    windowStateRef.current = windowState;
  }, [windowState]);

  useEffect(() => {
    previewWidthRef.current = previewWidth;
  }, [previewWidth]);

  useEffect(() => {
    tabZoomRef.current = tabZoom;
  }, [tabZoom]);

  useEffect(() => {
    closedTabsRef.current = closedTabs;
  }, [closedTabs]);

  const showToast = useCallback((message: string) => {
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, message });
  }, []);

  const askDialog = useCallback((request: DialogRequest): Promise<string> => {
    return new Promise((resolve) => {
      if (dialogResolveRef.current) {
        const previous = dialogResolveRef.current;
        dialogResolveRef.current = null;
        previous(request.cancelValue ?? 'cancel');
      }
      dialogResolveRef.current = resolve;
      const finish = (value: string) => {
        if (dialogResolveRef.current === resolve) dialogResolveRef.current = null;
        setMessageDialog(null);
        resolve(value);
      };
      setMessageDialog({
        title: request.title,
        message: request.message,
        actions: request.actions.map((action) => ({
          label: action.label,
          primary: action.primary,
          onAction: () => finish(action.value),
        })),
        onClose: () => finish(request.cancelValue ?? 'cancel'),
      });
    });
  }, []);

  const showAlert = useCallback(
    (title: string, message: string) => {
      void askDialog({
        title,
        message,
        actions: [{ label: 'Aceptar', value: 'ok', primary: true }],
      });
    },
    [askDialog],
  );

  const updateRecents = useCallback((updater: (files: string[]) => string[]) => {
    const next = sanitizeRecentFiles(updater(recentFilesRef.current));
    recentFilesRef.current = next;
    setRecentFilesState(next);
    void setRecentFiles(next).catch(() => undefined);
  }, []);

  const rememberRecent = useCallback(
    (path: string) => updateRecents((files) => addRecentFile(files, path)),
    [updateRecents],
  );

  const forgetRecent = useCallback(
    (path: string) => updateRecents((files) => removeRecentFile(files, path)),
    [updateRecents],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast((current) => (current?.id === toast.id ? null : current));
    }, TOAST_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let cancelled = false;

    void listSystemFonts()
      .then((list) => {
        if (!cancelled && list.length > 0) setFonts(list);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    void getRecentFiles()
      .then((files) => {
        if (cancelled) return;
        const sanitized = sanitizeRecentFiles(files);
        recentFilesRef.current = sanitized;
        setRecentFilesState(sanitized);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  const activeTab = getActiveTab(tabsState);
  const activeZoom = tabZoom[activeTab.id] ?? DEFAULT_ZOOM;
  const markdownAvailable = isMarkdownPath(activeTab.path);
  const previewVisible = markdownAvailable && activeTab.previewOpen;
  const previewText = previewSource.tabId === activeTab.id ? previewSource.text : '';

  const changeZoom = useCallback(
    (delta: number) => {
      setTabZoom((current) => ({
        ...current,
        [activeTab.id]: clampZoom((current[activeTab.id] ?? DEFAULT_ZOOM) + delta),
      }));
    },
    [activeTab.id],
  );

  const resetZoom = useCallback(() => {
    setTabZoom((current) => ({ ...current, [activeTab.id]: DEFAULT_ZOOM }));
  }, [activeTab.id]);

  const handleDirtyChange = useCallback((tabId: string, dirty: boolean) => {
    dispatch({ type: 'set-tab-dirty', tabId, dirty });
  }, []);

  const handleStatusChange = useCallback((nextStatus: EditorStatus) => {
    setStatus(nextStatus);
  }, []);

  const openPaths = useCallback(
    async (rawPaths: string[], source: 'recent' | 'other' = 'other') => {
      const paths: string[] = [];
      for (const raw of rawPaths) {
        const path = raw.trim();
        if (!path || paths.some((candidate) => areSamePath(candidate, path))) continue;
        paths.push(path);
      }
      if (paths.length === 0) return;

      const active = getActiveTab(tabsStateRef.current);
      let reusableTabId: string | null = active.path === null && !active.dirty ? active.id : null;
      const failures: string[] = [];
      let openedCount = 0;
      let removedMissingRecent = false;

      for (const path of paths) {
        const existing = tabsStateRef.current.tabs.find((tab) => areSamePath(tab.path, path));
        if (existing) {
          dispatch({ type: 'activate-tab', tabId: existing.id });
          openedCount += 1;
          continue;
        }

        try {
          const loaded = await readDocument(path);
          const existingAfter = tabsStateRef.current.tabs.find(
            (tab) => areSamePath(tab.path, loaded.path) || areSamePath(tab.path, path),
          );
          if (existingAfter) {
            dispatch({ type: 'activate-tab', tabId: existingAfter.id });
            openedCount += 1;
            continue;
          }

          const canReuse =
            reusableTabId !== null &&
            tabsStateRef.current.tabs.some(
              (tab) => tab.id === reusableTabId && tab.path === null && !tab.dirty,
            );
          const targetTabId = canReuse ? reusableTabId : null;
          if (canReuse) reusableTabId = null;

          dispatch({
            type: 'open-document',
            tabId: targetTabId,
            document: {
              path: loaded.path,
              title: fileTitleFromPath(loaded.path),
              encoding: loaded.encoding,
              lineEnding: loaded.lineEnding,
              text: loaded.text,
              fingerprint: loaded.fingerprint ?? null,
            },
          });
          rememberRecent(loaded.path);
          openedCount += 1;
        } catch (error) {
          if (fileErrorCode(error) === 'notFound' && source === 'recent') {
            forgetRecent(path);
            removedMissingRecent = true;
          } else {
            failures.push(`${fileTitleFromPath(path)}: ${fileErrorMessage(error)}`);
          }
        }
      }

      if (removedMissingRecent) {
        showToast('El archivo ya no existe y se quitó de la lista de recientes.');
      }
      if (failures.length > 0) {
        showAlert(
          failures.length === 1
            ? 'No se pudo abrir el archivo'
            : 'No se pudieron abrir algunos archivos',
          failures.join('\n'),
        );
      }
      if (openedCount > 0) editorRef.current?.focus();
    },
    [forgetRecent, rememberRecent, showAlert, showToast],
  );

  useEffect(() => {
    openPathsRef.current = openPaths;
  }, [openPaths]);

  const openFilesFromDialog = useCallback(async () => {
    if (fileBusyRef.current) return;
    fileBusyRef.current = true;
    try {
      const paths = await pickOpenFiles();
      if (paths.length > 0) await openPaths(paths);
    } catch (error) {
      showToast(fileErrorMessage(error));
    } finally {
      fileBusyRef.current = false;
    }
  }, [openPaths, showToast]);

  const handleOpenRecent = useCallback(
    (path: string) => {
      void openPaths([path], 'recent');
    },
    [openPaths],
  );

  const clearRecentFiles = useCallback(() => {
    updateRecents(() => []);
  }, [updateRecents]);

  const buildSettings = useCallback((): AppSettings => {
    return {
      schemaVersion: SCHEMA_VERSION,
      startup: startupModeRef.current,
      theme: themeRef.current,
      wordWrap: editorSettingsRef.current.wordWrap,
      lineNumbers: editorSettingsRef.current.lineNumbers,
      statusBar: editorSettingsRef.current.statusBar,
      fontFamily: editorSettingsRef.current.fontFamily,
      fontSize: editorSettingsRef.current.fontSize,
      window: windowStateRef.current,
      previewWidth: previewWidthRef.current,
    };
  }, []);

  const scheduleSettingsSave = useCallback(() => {
    if (!settingsReadyRef.current) return;
    if (settingsTimerRef.current !== null) window.clearTimeout(settingsTimerRef.current);
    settingsTimerRef.current = window.setTimeout(() => {
      settingsTimerRef.current = null;
      const run = () => saveSettings(buildSettings()).catch(() => undefined);
      const task = settingsSaveChainRef.current.then(run, run);
      settingsSaveChainRef.current = task;
    }, SETTINGS_DEBOUNCE_MS);
  }, [buildSettings]);

  const flushSettingsNow = useCallback(async () => {
    if (settingsTimerRef.current !== null) {
      window.clearTimeout(settingsTimerRef.current);
      settingsTimerRef.current = null;
    }
    if (!settingsReadyRef.current) return;
    const run = () => saveSettings(buildSettings());
    const task = settingsSaveChainRef.current.then(run, run);
    settingsSaveChainRef.current = task.catch(() => undefined);
    await task;
  }, [buildSettings]);

  const captureWindowBounds = useCallback(async () => {
    try {
      const bounds = await getWindowBounds();
      if (!bounds) return null;
      const previous = windowStateRef.current;
      const next: WindowState = bounds.maximized
        ? previous
          ? { ...previous, maximized: true }
          : bounds
        : bounds;
      if (
        previous &&
        previous.x === next.x &&
        previous.y === next.y &&
        previous.width === next.width &&
        previous.height === next.height &&
        previous.maximized === next.maximized
      ) {
        return previous;
      }
      windowStateRef.current = next;
      setWindowState(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  const buildSessionFileNow = useCallback((emptyTabs = false): SessionFile => {
    const state = tabsStateRef.current;
    const getView = (tabId: string) => {
      const live = editorRef.current?.getTabViewSnapshot(tabId);
      if (live) return live;
      const tab = state.tabs.find((candidate) => candidate.id === tabId);
      return {
        text: tab?.documentText ?? '',
        cursor: tab?.cursor ?? { anchor: 0, head: 0 },
        scroll: tab?.scroll ?? { top: 0, left: 0 },
      };
    };
    return buildSessionFile({
      tabs: state.tabs,
      activeTabId: state.activeTabId,
      nextTabNumber: state.nextTabNumber,
      tabZoom: tabZoomRef.current,
      getView,
      empty: emptyTabs,
    });
  }, []);

  const performSessionSave = useCallback(
    async (options?: { emptyTabs?: boolean }) => {
      if (!sessionBootDoneRef.current && !options?.emptyTabs) return;
      const state = tabsStateRef.current;
      const tabsToWrite = options?.emptyTabs ? [] : state.tabs;

      if (!options?.emptyTabs) {
        const captured: Array<{ tabId: string; version: number; text: string }> = [];
        for (const tab of tabsToWrite) {
          const version = draftVersionsRef.current.get(tab.id) ?? 1;
          const savedVersion = draftSavedVersionsRef.current.get(tab.id) ?? 0;
          if (version !== savedVersion) {
            const text = editorRef.current?.getTabText(tab.id) ?? tab.documentText;
            captured.push({ tabId: tab.id, version, text });
          }
        }
        for (const entry of captured) {
          await saveDraft(entry.tabId, entry.text);
          draftSavedVersionsRef.current.set(entry.tabId, entry.version);
        }
      }

      const sessionFile = buildSessionFileNow(Boolean(options?.emptyTabs));
      await saveSession(sessionFile);

      const ids = new Set(tabsToWrite.map((tab) => tab.id));
      for (const id of Array.from(draftVersionsRef.current.keys())) {
        if (ids.has(id)) continue;
        draftVersionsRef.current.delete(id);
        draftSavedVersionsRef.current.delete(id);
        draftLoadRevisionsRef.current.delete(id);
      }
    },
    [buildSessionFileNow],
  );

  const flushSession = useCallback(
    (options?: { emptyTabs?: boolean }) => {
      if (sessionTimerRef.current !== null) {
        window.clearTimeout(sessionTimerRef.current);
        sessionTimerRef.current = null;
      }
      const run = () => performSessionSave(options);
      const task = sessionSaveChainRef.current.then(run, run);
      sessionSaveChainRef.current = task.catch(() => undefined);
      return task;
    },
    [performSessionSave],
  );

  const scheduleSessionSave = useCallback(() => {
    if (!sessionBootDoneRef.current) return;
    if (sessionTimerRef.current !== null) window.clearTimeout(sessionTimerRef.current);
    sessionTimerRef.current = window.setTimeout(() => {
      sessionTimerRef.current = null;
      void flushSession().catch(() => undefined);
    }, SESSION_DEBOUNCE_MS);
  }, [flushSession]);

  const markDraftChanged = useCallback(
    (tabId: string) => {
      const current = draftVersionsRef.current.get(tabId) ?? 1;
      draftVersionsRef.current.set(tabId, current + 1);
      scheduleSessionSave();
    },
    [scheduleSessionSave],
  );

  const saveTab = useCallback(
    async (tabId: string, options: { saveAs?: boolean } = {}): Promise<SaveResult> => {
      if (fileBusyRef.current) return { outcome: 'failed' };
      const initialTab = tabsStateRef.current.tabs.find((candidate) => candidate.id === tabId);
      if (!initialTab) return { outcome: 'failed' };

      fileBusyRef.current = true;
      try {
        const text = editorRef.current?.getTabText(tabId) ?? initialTab.documentText;
        let encoding: TextEncoding = initialTab.encoding;
        const lineEnding: LineEnding = initialTab.lineEnding;

        if (encoding === 'windows-1252' && !canEncodeWindows1252(text)) {
          const choice = await askDialog({
            title: 'Guardar en ANSI',
            message:
              'El documento contiene caracteres que ANSI (Windows-1252) no puede representar. Guárdalo como UTF-8 para no perder datos.',
            actions: [
              { label: 'Guardar en UTF-8', value: 'utf8', primary: true },
              { label: 'Cancelar', value: 'cancel' },
            ],
            cancelValue: 'cancel',
          });
          if (choice !== 'utf8') return { outcome: 'cancelled' };
          encoding = 'utf-8';
        }

        let saveAs = Boolean(options.saveAs);
        let path: string | null = !saveAs && initialTab.path ? initialTab.path : null;
        let pickedWithDialog = false;
        let forceOverwrite = false;

        while (true) {
          if (saveAs || !path) {
            let chosen: string | null;
            try {
              chosen = await pickSaveFile(suggestedSavePath(initialTab.path, initialTab.title));
            } catch (error) {
              showToast(fileErrorMessage(error));
              return { outcome: 'failed' };
            }
            if (!chosen) return { outcome: 'cancelled' };
            path = chosen;
            pickedWithDialog = true;
            saveAs = false;
            break;
          }

          const currentTab =
            tabsStateRef.current.tabs.find((candidate) => candidate.id === tabId) ?? initialTab;
          if (currentTab.fileMissing) {
            showToast('El archivo ya no existe. Elige un nuevo destino para guardarlo.');
            saveAs = true;
            path = null;
            continue;
          }

          if (
            !forceOverwrite &&
            initialTab.savedFingerprint &&
            initialTab.path &&
            areSamePath(path, initialTab.path)
          ) {
            let currentFingerprint: FileFingerprint;
            try {
              currentFingerprint = await getFileFingerprint(path);
            } catch (error) {
              if (fileErrorCode(error) === 'notFound') {
                showToast('El archivo ya no existe. Elige un nuevo destino para guardarlo.');
                saveAs = true;
                path = null;
                continue;
              }
              showAlert(
                'No se pudo guardar el archivo',
                `${fileTitleFromPath(path)}: ${fileErrorMessage(error)}`,
              );
              return { outcome: 'failed' };
            }

            if (
              currentTab.conflict ||
              !sameFingerprint(initialTab.savedFingerprint, currentFingerprint)
            ) {
              const choice = await askDialog({
                title: 'El archivo cambió fuera',
                message: `El archivo «${initialTab.title}» cambió fuera de SuperNotas. ¿Quieres sobrescribir el archivo con el contenido actual, guardarlo con otro nombre o cancelar?`,
                actions: [
                  { label: 'Sobrescribir', value: 'overwrite' },
                  { label: 'Guardar como…', value: 'saveAs', primary: true },
                  { label: 'Cancelar', value: 'cancel' },
                ],
                cancelValue: 'cancel',
              });
              if (choice === 'cancel') return { outcome: 'cancelled' };
              if (choice === 'overwrite') {
                forceOverwrite = true;
              } else {
                saveAs = true;
                path = null;
                continue;
              }
            }
          }
          break;
        }

        if (!path) return { outcome: 'cancelled' };

        const conflict = tabsStateRef.current.tabs.find(
          (candidate) => candidate.id !== tabId && areSamePath(candidate.path, path),
        );
        if (conflict) {
          showAlert(
            pickedWithDialog || options.saveAs || initialTab.path === null
              ? 'Guardar como'
              : 'Guardar',
            `La ruta ya está abierta en otra pestaña («${conflict.title}»).`,
          );
          return { outcome: 'failed' };
        }

        let writeResult: FileFingerprint | undefined;
        try {
          writeResult = await writeDocument(path, text, encoding, lineEnding);
        } catch (error) {
          if (fileErrorCode(error) === 'ansiUnrepresentable') {
            const choice = await askDialog({
              title: 'Guardar en ANSI',
              message:
                'El documento contiene caracteres que ANSI (Windows-1252) no puede representar. Guárdalo como UTF-8 para no perder datos.',
              actions: [
                { label: 'Guardar en UTF-8', value: 'utf8', primary: true },
                { label: 'Cancelar', value: 'cancel' },
              ],
              cancelValue: 'cancel',
            });
            if (choice !== 'utf8') return { outcome: 'cancelled' };
            encoding = 'utf-8';
            try {
              writeResult = await writeDocument(path, text, encoding, lineEnding);
            } catch (retryError) {
              showAlert(
                'No se pudo guardar el archivo',
                `${fileTitleFromPath(path)}: ${fileErrorMessage(retryError)}`,
              );
              return { outcome: 'failed' };
            }
          } else {
            showAlert(
              'No se pudo guardar el archivo',
              `${fileTitleFromPath(path)}: ${fileErrorMessage(error)}`,
            );
            return { outcome: 'failed' };
          }
        }

        const contentDirty = editorRef.current?.markSaved(tabId, text) ?? false;
        const savedFingerprint =
          writeResult && typeof writeResult === 'object' ? writeResult : null;
        dispatch({
          type: 'mark-tab-saved',
          tabId,
          path,
          title: fileTitleFromPath(path),
          encoding,
          lineEnding,
          contentDirty,
          savedFingerprint,
        });
        rememberRecent(path);
        if (tabId === tabsStateRef.current.activeTabId) editorRef.current?.focus();
        return { outcome: 'saved', path };
      } finally {
        fileBusyRef.current = false;
      }
    },
    [askDialog, rememberRecent, showAlert, showToast],
  );

  const saveActiveTab = useCallback(
    (saveAs: boolean) => {
      const tab = getActiveTab(tabsStateRef.current);
      void saveTab(tab.id, { saveAs });
    },
    [saveTab],
  );

  const performClose = useCallback(
    async (options: { emptySession?: boolean } = {}) => {
      if (closeInProgressRef.current) return;
      closeInProgressRef.current = true;
      try {
        await captureWindowBounds();
        await flushSettingsNow();
        await flushSession(options.emptySession ? { emptyTabs: true } : undefined);
        await destroyWindow();
      } catch (error) {
        closeInProgressRef.current = false;
        const choice = await askDialog({
          title: 'No se pudo guardar la sesión',
          message: `No se pudo guardar la sesión: ${fileErrorMessage(error)} Puedes reintentar o cerrar de todos modos.`,
          actions: [
            { label: 'Reintentar', value: 'retry', primary: true },
            { label: 'Cerrar de todos modos', value: 'force' },
          ],
          cancelValue: 'cancel',
        });
        if (choice === 'retry') {
          await performCloseRef.current(options);
        } else if (choice === 'force') {
          try {
            await destroyWindow();
          } catch (destroyError) {
            showToast(fileErrorMessage(destroyError));
          }
        }
        return;
      }
      closeInProgressRef.current = false;
    },
    [askDialog, captureWindowBounds, flushSession, flushSettingsNow, showToast],
  );

  useEffect(() => {
    performCloseRef.current = performClose;
  }, [performClose]);

  const requestCloseTab = useCallback(
    async (tabId: string) => {
      const state = tabsStateRef.current;
      const tab = state.tabs.find((candidate) => candidate.id === tabId);
      if (!tab) return;
      const isLast = state.tabs.length === 1;
      let closedPath = tab.path;

      if (tab.dirty) {
        const choice = await askDialog({
          title: 'Cerrar pestaña',
          message: `¿Quieres guardar los cambios de «${tab.title}» antes de cerrarla?`,
          actions: [
            { label: 'Guardar', value: 'save', primary: true },
            { label: 'No guardar', value: 'discard' },
            { label: 'Cancelar', value: 'cancel' },
          ],
          cancelValue: 'cancel',
        });
        if (choice === 'cancel') return;
        if (choice === 'save') {
          const result = await saveTab(tabId, {});
          if (result.outcome !== 'saved') return;
          closedPath = result.path ?? closedPath;
        }
      }

      if (isLast) {
        await performCloseRef.current({ emptySession: true });
        return;
      }

      if (closedPath) {
        const nextClosed = [...closedTabsRef.current, { path: closedPath }].slice(-MAX_CLOSED_TABS);
        closedTabsRef.current = nextClosed;
        setClosedTabs(nextClosed);
      }
      dispatch({ type: 'close-tab', tabId });
    },
    [askDialog, saveTab],
  );

  const reopenClosedTab = useCallback(async () => {
    const stack = closedTabsRef.current;
    const last = stack[stack.length - 1];
    if (!last) return;
    const next = stack.slice(0, -1);
    closedTabsRef.current = next;
    setClosedTabs(next);
    await openPathsRef.current([last.path]);
  }, []);

  const handleEncodingChange = useCallback(
    (encoding: TextEncoding) => {
      const tab = getActiveTab(tabsStateRef.current);
      if (tab.encoding === encoding) return;

      const text = editorRef.current?.getTabText(tab.id) ?? tab.documentText;
      if (encoding === 'windows-1252' && !canEncodeWindows1252(text)) {
        void (async () => {
          const choice = await askDialog({
            title: 'Codificación ANSI',
            message:
              'Algunos caracteres del documento no se pueden representar en ANSI (Windows-1252). Puedes usar UTF-8 para no perderlos.',
            actions: [
              { label: 'Usar UTF-8', value: 'utf8', primary: true },
              { label: 'Mantener ANSI', value: 'ansi' },
            ],
            cancelValue: 'cancel',
          });
          if (choice === 'utf8') {
            dispatch({ type: 'set-tab-encoding', tabId: tab.id, encoding: 'utf-8' });
          } else if (choice === 'ansi') {
            dispatch({ type: 'set-tab-encoding', tabId: tab.id, encoding: 'windows-1252' });
          }
        })();
        return;
      }

      dispatch({ type: 'set-tab-encoding', tabId: tab.id, encoding });
    },
    [askDialog],
  );

  const handleLineEndingChange = useCallback((lineEnding: LineEnding) => {
    const tab = getActiveTab(tabsStateRef.current);
    dispatch({ type: 'set-tab-line-ending', tabId: tab.id, lineEnding });
  }, []);

  const handlePreviewWidthChange = useCallback((width: number) => {
    setPreviewWidth(clampPreviewWidth(width));
  }, []);

  const resetSettings = useCallback(() => {
    const defaults = DEFAULT_APP_SETTINGS;
    const nextEditorSettings: EditorSettings = {
      wordWrap: defaults.wordWrap,
      lineNumbers: defaults.lineNumbers,
      statusBar: defaults.statusBar,
      fontFamily: defaults.fontFamily,
      fontSize: defaults.fontSize,
    };
    themeRef.current = defaults.theme;
    startupModeRef.current = defaults.startup;
    editorSettingsRef.current = nextEditorSettings;
    previewWidthRef.current = defaults.previewWidth;
    setTheme(defaults.theme);
    setStartupMode(defaults.startup);
    setEditorSettings(nextEditorSettings);
    setPreviewWidth(defaults.previewWidth);
  }, []);

  const handleRequestResetSettings = useCallback(() => {
    void askDialog({
      title: 'Restablecer ajustes',
      message:
        'Se restaurarán los valores predeterminados de apariencia, inicio, editor y vista previa. Las pestañas abiertas, los archivos, los borradores y las asociaciones de Windows no cambiarán.',
      actions: [
        { label: 'Cancelar', value: 'cancel', primary: true },
        { label: 'Restablecer', value: 'reset' },
      ],
      cancelValue: 'cancel',
    }).then((choice) => {
      if (choice !== 'reset') return;
      resetSettings();
      showToast('Ajustes restablecidos.');
    });
  }, [askDialog, resetSettings, showToast]);

  const handleOpenDefaultAppsSettings = useCallback(() => {
    void openDefaultAppsSettings().catch((error) => showToast(fileErrorMessage(error)));
  }, [showToast]);

  const togglePreview = useCallback(() => {
    const state = tabsStateRef.current;
    const tab = state.tabs.find((candidate) => candidate.id === state.activeTabId);
    if (!tab || !isMarkdownPath(tab.path)) return;
    const nextOpen = !tab.previewOpen;
    if (nextOpen) {
      const text = editorRef.current?.getTabText(tab.id) ?? tab.documentText;
      setPreviewSource({ tabId: tab.id, text });
      setPreviewHtml('');
    }
    dispatch({ type: 'set-tab-preview-open', tabId: tab.id, open: nextOpen });
  }, []);

  const handleDocumentChange = useCallback(
    (tabId: string, doc: Text) => {
      markDraftChanged(tabId);
      const state = tabsStateRef.current;
      if (tabId !== state.activeTabId) return;
      const tab = state.tabs.find((candidate) => candidate.id === tabId);
      if (tab && tab.previewOpen && isMarkdownPath(tab.path)) {
        setPreviewSource({ tabId, text: doc.toString() });
      }
    },
    [markDraftChanged],
  );

  const handleActiveDocumentChange = useCallback((tabId: string, doc: Text) => {
    setPreviewSource({ tabId, text: doc.toString() });
  }, []);

  const handlePreviewRendered = useCallback((html: string) => {
    setPreviewHtml(html);
  }, []);

  const handleOpenExternalError = useCallback(
    (error: unknown) => {
      showToast(fileErrorMessage(error));
    },
    [showToast],
  );

  const printPlainText = useCallback(() => {
    printCounterRef.current += 1;
    setPrintJob({
      id: printCounterRef.current,
      mode: 'text',
      text: editorRef.current?.getText() ?? '',
      fontFamily: editorSettingsRef.current.fontFamily,
      fontSize: editorSettingsRef.current.fontSize,
    });
  }, []);

  const printPreview = useCallback(() => {
    if (!previewVisible) return;
    printCounterRef.current += 1;
    setPrintJob({
      id: printCounterRef.current,
      mode: 'preview',
      html: previewHtml,
    });
  }, [previewHtml, previewVisible]);

  useEffect(() => {
    if (!printJob) return;
    void printWindow().catch((error) => showToast(fileErrorMessage(error)));
  }, [printJob, showToast]);

  const executeCommand = useCallback(
    (commandId: CommandId) => {
      const editorCommand = EDITOR_COMMANDS[commandId];
      if (editorCommand) {
        editorRef.current?.exec(editorCommand);
        return;
      }

      switch (commandId) {
        case 'tab.new':
          dispatch({ type: 'new-tab' });
          break;
        case 'tab.close':
          void requestCloseTab(tabsStateRef.current.activeTabId);
          break;
        case 'tab.reopenClosed':
          void reopenClosedTab();
          break;
        case 'tab.next':
          dispatch({ type: 'next-tab' });
          break;
        case 'tab.previous':
          dispatch({ type: 'previous-tab' });
          break;
        case 'tab.select.1':
          dispatch({ type: 'select-tab', index: 0 });
          break;
        case 'tab.select.2':
          dispatch({ type: 'select-tab', index: 1 });
          break;
        case 'tab.select.3':
          dispatch({ type: 'select-tab', index: 2 });
          break;
        case 'tab.select.4':
          dispatch({ type: 'select-tab', index: 3 });
          break;
        case 'tab.select.5':
          dispatch({ type: 'select-tab', index: 4 });
          break;
        case 'tab.select.6':
          dispatch({ type: 'select-tab', index: 5 });
          break;
        case 'tab.select.7':
          dispatch({ type: 'select-tab', index: 6 });
          break;
        case 'tab.select.8':
          dispatch({ type: 'select-tab', index: 7 });
          break;
        case 'tab.select.last':
          dispatch({ type: 'select-last-tab' });
          break;
        case 'app.settings':
          setSettingsOpen(true);
          break;
        case 'app.about':
          setAboutOpen(true);
          break;
        case 'app.exit':
          void closeWindow().catch(() => undefined);
          break;
        case 'file.open':
          void openFilesFromDialog();
          break;
        case 'file.save':
          saveActiveTab(false);
          break;
        case 'file.saveAs':
          saveActiveTab(true);
          break;
        case 'file.print':
          printPlainText();
          break;
        case 'file.printPreview':
          printPreview();
          break;
        case 'view.theme.system':
          setTheme('system');
          break;
        case 'view.theme.light':
          setTheme('light');
          break;
        case 'view.theme.dark':
          setTheme('dark');
          break;
        case 'view.preview':
          togglePreview();
          break;
        case 'edit.find':
          editorRef.current?.openFind('find');
          break;
        case 'edit.replace':
          editorRef.current?.openFind('replace');
          break;
        case 'edit.findNext':
          editorRef.current?.findNext();
          break;
        case 'edit.findPrevious':
          editorRef.current?.findPrevious();
          break;
        case 'view.wordWrap':
          setEditorSettings((current) => ({ ...current, wordWrap: !current.wordWrap }));
          break;
        case 'view.lineNumbers':
          setEditorSettings((current) => ({ ...current, lineNumbers: !current.lineNumbers }));
          break;
        case 'view.statusBar':
          setEditorSettings((current) => ({ ...current, statusBar: !current.statusBar }));
          break;
        case 'view.zoomIn':
          changeZoom(ZOOM_STEP);
          break;
        case 'view.zoomOut':
          changeZoom(-ZOOM_STEP);
          break;
        case 'view.zoomReset':
          resetZoom();
          break;
        default: {
          showToast('La acción solicitada no está disponible.');
        }
      }
    },
    [
      changeZoom,
      openFilesFromDialog,
      printPlainText,
      printPreview,
      reopenClosedTab,
      requestCloseTab,
      resetZoom,
      saveActiveTab,
      showToast,
      togglePreview,
    ],
  );

  const commands = useMemo(() => {
    const entries = (Object.keys(COMMANDS) as CommandId[]).map((id) => {
      const definition = COMMANDS[id];
      const resolved: ResolvedCommand = {
        ...definition,
        enabled: AVAILABLE_COMMANDS.has(id) && (id !== 'tab.reopenClosed' || closedTabs.length > 0),
      };

      if (id === 'view.preview') {
        resolved.enabled = markdownAvailable;
        resolved.checked = previewVisible;
        if (!markdownAvailable) resolved.disabledReason = PREVIEW_DISABLED_REASON;
      } else if (id === 'file.printPreview') {
        resolved.enabled = previewVisible;
        if (!previewVisible) {
          resolved.disabledReason = markdownAvailable
            ? 'Activa la vista previa de Markdown para imprimirla.'
            : PREVIEW_DISABLED_REASON;
        }
      }

      if (definition.checkable) {
        switch (id) {
          case 'view.theme.system':
            resolved.checked = theme === 'system';
            break;
          case 'view.theme.light':
            resolved.checked = theme === 'light';
            break;
          case 'view.theme.dark':
            resolved.checked = theme === 'dark';
            break;
          case 'view.wordWrap':
            resolved.checked = editorSettings.wordWrap;
            break;
          case 'view.lineNumbers':
            resolved.checked = editorSettings.lineNumbers;
            break;
          case 'view.statusBar':
            resolved.checked = editorSettings.statusBar;
            break;
          default:
            break;
        }
      }

      return [id, resolved] as const;
    });

    return Object.fromEntries(entries) as Record<CommandId, ResolvedCommand>;
  }, [
    closedTabs.length,
    editorSettings.lineNumbers,
    editorSettings.statusBar,
    editorSettings.wordWrap,
    markdownAvailable,
    previewVisible,
    theme,
  ]);

  useAppShortcuts(commands, executeCommand, settingsOpen || aboutOpen || messageDialog !== null);

  useEffect(() => {
    if (!sessionBootDoneRef.current) {
      prevSessionTabsRef.current = {
        ids: tabsState.tabs.map((tab) => tab.id),
        activeTabId: tabsState.activeTabId,
      };
      return;
    }
    const ids = tabsState.tabs.map((tab) => tab.id);
    const previous = prevSessionTabsRef.current;
    const removed = previous.ids.some((id) => !ids.includes(id));
    const activeChanged = previous.activeTabId !== tabsState.activeTabId;
    prevSessionTabsRef.current = { ids, activeTabId: tabsState.activeTabId };
    if (removed || activeChanged) {
      void flushSession().catch(() => undefined);
    } else {
      scheduleSessionSave();
    }
  }, [tabsState, flushSession, scheduleSessionSave]);

  useEffect(() => {
    for (const tab of tabsState.tabs) {
      const previousRevision = draftLoadRevisionsRef.current.get(tab.id);
      if (
        sessionBootDoneRef.current &&
        previousRevision !== undefined &&
        previousRevision !== tab.loadRevision
      ) {
        const current = draftVersionsRef.current.get(tab.id) ?? 1;
        draftVersionsRef.current.set(tab.id, current + 1);
      }
      draftLoadRevisionsRef.current.set(tab.id, tab.loadRevision);
    }
  }, [tabsState]);

  useEffect(() => {
    if (!sessionBootDoneRef.current) return;
    scheduleSessionSave();
  }, [status, scheduleSessionSave]);

  useEffect(() => {
    if (!sessionBootDoneRef.current) return;
    scheduleSessionSave();
  }, [tabZoom, scheduleSessionSave]);

  useEffect(() => {
    if (!settingsReady) return;
    if (skipInitialSettingsSaveRef.current) {
      skipInitialSettingsSaveRef.current = false;
      return;
    }
    scheduleSettingsSave();
  }, [
    settingsReady,
    theme,
    editorSettings,
    startupMode,
    windowState,
    previewWidth,
    scheduleSettingsSave,
  ]);

  useEffect(() => {
    if (!settingsReady) return;
    let disposed = false;
    let unlistenMove: Unlisten | undefined;
    let unlistenResize: Unlisten | undefined;

    void captureWindowBounds();
    void onWindowMoved(() => {
      if (!disposed) void captureWindowBounds();
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlistenMove = stopListening;
      })
      .catch(() => undefined);
    void onWindowResized(() => {
      if (!disposed) void captureWindowBounds();
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlistenResize = stopListening;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      unlistenMove?.();
      unlistenResize?.();
    };
  }, [settingsReady, captureWindowBounds]);

  useEffect(() => {
    let disposed = false;
    let unlistenClose: Unlisten | undefined;

    void onCloseRequested(() => {
      if (disposed) return;
      void performCloseRef.current({});
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlistenClose = stopListening;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      unlistenClose?.();
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    const queueOrOpen = (paths: string[]) => {
      if (paths.length === 0) return;
      if (!bootReadyRef.current) {
        pendingPathsRef.current.push(...paths);
        return;
      }
      void openPathsRef.current(paths);
    };

    let secondUnlisten: Unlisten | undefined;
    void onSecondInstanceOpen((payload) => {
      if (!disposed) queueOrOpen(payload.files);
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else secondUnlisten = stopListening;
      })
      .catch(() => undefined);

    let dropUnlisten: Unlisten | undefined;
    void onFileDrop({
      onEnter: (paths) => {
        if (!disposed && paths.length > 0) setDropActive(true);
      },
      onLeave: () => {
        if (!disposed) setDropActive(false);
      },
      onDrop: (paths) => {
        if (disposed) return;
        setDropActive(false);
        queueOrOpen(paths);
      },
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else dropUnlisten = stopListening;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      secondUnlisten?.();
      dropUnlisten?.();
    };
  }, []);

  useEffect(() => {
    if (!bootReady) return;
    let disposed = false;
    bootReadyRef.current = true;

    const pending = pendingPathsRef.current.splice(0);
    if (pending.length > 0) void openPathsRef.current(pending);

    void getStartupFiles()
      .then((paths) => {
        if (!disposed && paths.length > 0) void openPathsRef.current(paths);
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
    };
  }, [bootReady]);

  useEffect(() => {
    let disposed = false;

    const initialize = async () => {
      let settings: AppSettings = { ...DEFAULT_APP_SETTINGS };
      try {
        const loaded = await loadSettings();
        if (disposed) return;
        settings = normalizeSettings(loaded);
      } catch {
        // Defaults are used when persisted settings cannot be read.
      }
      if (disposed) return;

      const nextEditorSettings: EditorSettings = {
        wordWrap: settings.wordWrap,
        lineNumbers: settings.lineNumbers,
        statusBar: settings.statusBar,
        fontFamily: settings.fontFamily,
        fontSize: settings.fontSize,
      };
      themeRef.current = settings.theme;
      editorSettingsRef.current = nextEditorSettings;
      startupModeRef.current = settings.startup;
      const nextPreviewWidth = clampPreviewWidth(settings.previewWidth);
      previewWidthRef.current = nextPreviewWidth;
      setPreviewWidth(nextPreviewWidth);
      setTheme(settings.theme);
      setEditorSettings(nextEditorSettings);
      setStartupMode(settings.startup);
      if (settings.window) {
        windowStateRef.current = settings.window;
        setWindowState(settings.window);
        try {
          await applyWindowBounds(settings.window);
        } catch {
          // Ignore window placement errors on unusual desktops.
        }
      }
      if (disposed) return;

      let bundle: SessionBundle = { session: null, drafts: [] };
      try {
        const loaded = await loadSession();
        if (disposed) return;
        if (loaded && typeof loaded === 'object') bundle = loaded;
      } catch {
        // A missing or unreadable session starts with a blank document.
      }
      if (disposed) return;

      if (settings.startup === 'blank') {
        if (bundle.session) {
          try {
            await clearSession();
          } catch {
            // Ignore cleanup errors; startup will still open a blank document.
          }
        }
        if (disposed) return;
        draftVersionsRef.current.clear();
        draftSavedVersionsRef.current.clear();
        draftLoadRevisionsRef.current.clear();
        prevSessionTabsRef.current = {
          ids: tabsStateRef.current.tabs.map((tab) => tab.id),
          activeTabId: tabsStateRef.current.activeTabId,
        };
      } else if (bundle.session && bundle.session.tabs.length > 0) {
        let restored: RestoredSession;
        try {
          restored = await restoreSession(bundle, readDocument);
        } catch {
          const initial = createInitialTabsState();
          restored = {
            tabs: initial.tabs,
            activeTabId: initial.activeTabId,
            nextTabNumber: initial.nextTabNumber,
            zoom: {},
            notices: [],
          };
        }
        if (disposed) return;
        draftVersionsRef.current.clear();
        draftSavedVersionsRef.current.clear();
        draftLoadRevisionsRef.current.clear();
        for (const tab of restored.tabs) {
          draftVersionsRef.current.set(tab.id, 1);
          draftSavedVersionsRef.current.set(tab.id, 1);
          draftLoadRevisionsRef.current.set(tab.id, tab.loadRevision);
        }
        prevSessionTabsRef.current = {
          ids: restored.tabs.map((tab) => tab.id),
          activeTabId: restored.activeTabId,
        };
        setTabZoom(restored.zoom);
        dispatch({
          type: 'restore-session',
          tabs: restored.tabs,
          activeTabId: restored.activeTabId,
          nextTabNumber: restored.nextTabNumber,
        });
        if (restored.notices.length > 0) {
          showAlert('Avisos de archivos', restored.notices.join('\n'));
        }
      }

      if (disposed) return;
      settingsReadyRef.current = true;
      skipInitialSettingsSaveRef.current = true;
      sessionBootDoneRef.current = true;
      setSettingsReady(true);
      setBootReady(true);
    };

    void initialize();
    return () => {
      disposed = true;
    };
  }, [showAlert]);

  useEffect(() => {
    return () => {
      if (sessionTimerRef.current !== null) window.clearTimeout(sessionTimerRef.current);
      if (settingsTimerRef.current !== null) window.clearTimeout(settingsTimerRef.current);
    };
  }, []);

  const handleNewTab = useCallback(() => dispatch({ type: 'new-tab' }), []);
  const handleActivateTab = useCallback(
    (tabId: string) => dispatch({ type: 'activate-tab', tabId }),
    [],
  );
  const handleCloseTab = useCallback(
    (tabId: string) => {
      void requestCloseTab(tabId);
    },
    [requestCloseTab],
  );
  const handleMoveTab = useCallback(
    (tabId: string, insertionIndex: number) =>
      dispatch({ type: 'move-tab', tabId, insertionIndex }),
    [],
  );

  const handleMinimize = () => {
    void minimizeWindow().catch(() => undefined);
  };

  const handleToggleMaximize = () => {
    void toggleMaximizeWindow().catch(() => undefined);
  };

  const handleCloseWindow = () => {
    void closeWindow().catch(() => undefined);
  };

  const handleSessionActivity = useCallback(() => {
    scheduleSessionSave();
  }, [scheduleSessionSave]);

  return (
    <>
      <div className="app-shell">
        <ResizeHandles />

        <TitleBar
          activeTabId={tabsState.activeTabId}
          maximized={maximized}
          onActivateTab={handleActivateTab}
          onCloseTab={handleCloseTab}
          onCloseWindow={handleCloseWindow}
          onMinimize={handleMinimize}
          onMoveTab={handleMoveTab}
          onNewTab={handleNewTab}
          onToggleMaximize={handleToggleMaximize}
          tabs={tabsState.tabs}
        />

        <MenuBar
          commands={commands}
          onClearRecent={clearRecentFiles}
          onCommand={executeCommand}
          onOpenRecent={handleOpenRecent}
          onTogglePreview={togglePreview}
          previewAvailable={markdownAvailable}
          previewOpen={previewVisible}
          recentFiles={recentFiles}
        />

        <main className={`workspace${previewVisible ? ' workspace-with-preview' : ''}`}>
          <section
            aria-labelledby={`tab-${tabsState.activeTabId}`}
            className="editor-panel"
            id="editor-panel"
            role="tabpanel"
            tabIndex={-1}
          >
            <EditorPane
              activeTabId={tabsState.activeTabId}
              dark={resolvedTheme === 'dark'}
              onActiveDocumentChange={handleActiveDocumentChange}
              onDirtyChange={handleDirtyChange}
              onDocumentChange={handleDocumentChange}
              onSessionActivity={handleSessionActivity}
              onStatusChange={handleStatusChange}
              previewActive={previewVisible}
              ref={editorRef}
              settings={editorSettings}
              tabs={tabsState.tabs}
              zoom={activeZoom}
            />
          </section>
          {previewVisible ? (
            <>
              <PreviewDivider onChange={handlePreviewWidthChange} width={previewWidth} />
              <section
                aria-label="Vista previa de Markdown"
                className="markdown-preview-panel"
                data-testid="markdown-preview"
                style={{ width: `${Number((previewWidth * 100).toFixed(2))}%` }}
                tabIndex={0}
              >
                <MarkdownPreview
                  key={`${activeTab.id}:${activeTab.path ?? ''}`}
                  markdown={previewText}
                  markdownPath={activeTab.path ?? ''}
                  onOpenExternalError={handleOpenExternalError}
                  onRenderedChange={handlePreviewRendered}
                />
              </section>
            </>
          ) : null}
        </main>

        {editorSettings.statusBar ? (
          <StatusBar
            encoding={activeTab.encoding}
            lineEnding={activeTab.lineEnding}
            onEncodingChange={handleEncodingChange}
            onLineEndingChange={handleLineEndingChange}
            status={status}
            zoom={activeZoom}
          />
        ) : null}

        {settingsOpen ? (
          <SettingsDialog
            fontFamily={editorSettings.fontFamily}
            fonts={fonts}
            fontSize={editorSettings.fontSize}
            lineNumbers={editorSettings.lineNumbers}
            onChangeFontFamily={(fontFamily) =>
              setEditorSettings((current) => ({ ...current, fontFamily }))
            }
            onChangeFontSize={(fontSize) =>
              setEditorSettings((current) => ({ ...current, fontSize }))
            }
            onChangeLineNumbers={(lineNumbers) =>
              setEditorSettings((current) => ({ ...current, lineNumbers }))
            }
            onChangePreviewWidth={handlePreviewWidthChange}
            onChangeStartupMode={setStartupMode}
            onChangeStatusBar={(statusBar) =>
              setEditorSettings((current) => ({ ...current, statusBar }))
            }
            onChangeTheme={setTheme}
            onChangeWordWrap={(wordWrap) =>
              setEditorSettings((current) => ({ ...current, wordWrap }))
            }
            onClose={() => setSettingsOpen(false)}
            onOpenDefaultApps={handleOpenDefaultAppsSettings}
            onResetSettings={handleRequestResetSettings}
            previewWidth={previewWidth}
            startupMode={startupMode}
            statusBar={editorSettings.statusBar}
            theme={theme}
            wordWrap={editorSettings.wordWrap}
          />
        ) : null}

        {aboutOpen ? <AboutDialog onClose={() => setAboutOpen(false)} /> : null}

        {messageDialog ? (
          <MessageDialog
            actions={messageDialog.actions}
            message={messageDialog.message}
            onClose={messageDialog.onClose}
            title={messageDialog.title}
          />
        ) : null}

        {dropActive ? (
          <div className="drop-overlay" data-testid="drop-overlay" role="status">
            <div className="drop-overlay-card">
              <DropIcon size={30} />
              <span>Suelta los archivos para abrirlos</span>
            </div>
          </div>
        ) : null}

        {toast ? <Toast message={toast.message} /> : null}
      </div>

      {printJob ? (
        printJob.mode === 'text' ? (
          <pre
            aria-hidden="true"
            className="print-document"
            style={{ fontFamily: printJob.fontFamily, fontSize: `${printJob.fontSize}px` }}
          >
            {printJob.text}
          </pre>
        ) : (
          <div
            aria-hidden="true"
            className="print-document print-document-preview markdown-body"
            dangerouslySetInnerHTML={{ __html: printJob.html }}
          />
        )
      ) : null}
    </>
  );
}
