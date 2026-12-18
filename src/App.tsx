import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { COMMANDS, type CommandId, type ResolvedCommand } from './app/commands';
import { MessageDialog, type MessageDialogAction } from './components/MessageDialog';
import { MenuBar } from './components/MenuBar';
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
import {
  addRecentFile,
  areSamePath,
  fileTitleFromPath,
  removeRecentFile,
  sanitizeRecentFiles,
  suggestedSavePath,
} from './files/paths';
import { useAppShortcuts } from './hooks/useAppShortcuts';
import { useMaximizedWindow } from './hooks/useMaximizedWindow';
import { useResolvedTheme } from './hooks/useResolvedTheme';
import {
  closeWindow,
  getRecentFiles,
  getStartupFiles,
  listSystemFonts,
  minimizeWindow,
  onFileDrop,
  onSecondInstanceOpen,
  pickOpenFiles,
  pickSaveFile,
  printWindow,
  readDocument,
  setRecentFiles,
  toggleMaximizeWindow,
  writeDocument,
  type ThemePreference,
  type Unlisten,
} from './lib/platform';
import { createInitialTabsState, getActiveTab, tabsReducer } from './state/tabs';

const AVAILABLE_COMMANDS = new Set<CommandId>(
  Object.values(COMMANDS)
    .filter((command) => command.phase <= 3)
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

interface MessageDialogState {
  title: string;
  message: string;
  actions: MessageDialogAction[];
  onClose: () => void;
}

interface PrintJob {
  id: number;
  text: string;
  fontFamily: string;
  fontSize: number;
}

const TOAST_DURATION_MS = 2600;

export default function App() {
  const [tabsState, dispatch] = useReducer(tabsReducer, undefined, createInitialTabsState);
  const [theme, setTheme] = useState<ThemePreference>('system');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(DEFAULT_EDITOR_SETTINGS);
  const [tabZoom, setTabZoom] = useState<Record<string, number>>({});
  const [status, setStatus] = useState<EditorStatus>(EMPTY_EDITOR_STATUS);
  const [fonts, setFonts] = useState<string[]>(FALLBACK_FONTS);
  const [recentFiles, setRecentFilesState] = useState<string[]>([]);
  const [messageDialog, setMessageDialog] = useState<MessageDialogState | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);

  const toastCounterRef = useRef(0);
  const printCounterRef = useRef(0);
  const fileBusyRef = useRef(false);
  const editorRef = useRef<EditorPaneHandle>(null);
  const tabsStateRef = useRef(tabsState);
  const recentFilesRef = useRef(recentFiles);
  const editorSettingsRef = useRef(editorSettings);
  const openPathsRef = useRef<(paths: string[], source?: 'recent' | 'other') => Promise<void>>(
    async () => undefined,
  );
  const saveTabRef = useRef<
    (tabId: string, saveAs: boolean, encodingOverride?: TextEncoding, forcedPath?: string) => void
  >(() => undefined);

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

  const showToast = useCallback((message: string) => {
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, message });
  }, []);

  const showAlert = useCallback((title: string, message: string) => {
    setMessageDialog({
      title,
      message,
      actions: [{ label: 'Aceptar', primary: true, onAction: () => setMessageDialog(null) }],
      onClose: () => setMessageDialog(null),
    });
  }, []);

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

  const saveTabWithEncoding = useCallback(
    async (
      tabId: string,
      saveAs: boolean,
      encodingOverride?: TextEncoding,
      forcedPath?: string,
    ) => {
      if (fileBusyRef.current) return;

      const tab = tabsStateRef.current.tabs.find((candidate) => candidate.id === tabId);
      if (!tab) return;

      const text = editorRef.current?.getText() ?? '';
      const encoding = encodingOverride ?? tab.encoding;
      const lineEnding = tab.lineEnding;

      if (encoding === 'windows-1252' && !canEncodeWindows1252(text)) {
        setMessageDialog({
          title: 'Guardar en ANSI',
          message:
            'El documento contiene caracteres que ANSI (Windows-1252) no puede representar. Guárdalo como UTF-8 para no perder datos.',
          actions: [
            {
              label: 'Guardar en UTF-8',
              primary: true,
              onAction: () => {
                setMessageDialog(null);
                saveTabRef.current(tabId, saveAs, 'utf-8', forcedPath);
              },
            },
            { label: 'Cancelar', onAction: () => setMessageDialog(null) },
          ],
          onClose: () => setMessageDialog(null),
        });
        return;
      }

      fileBusyRef.current = true;
      try {
        let path = forcedPath ?? tab.path;
        const mustPickPath = !forcedPath && (saveAs || !path);
        if (mustPickPath) {
          const chosen = await pickSaveFile(suggestedSavePath(tab.path, tab.title));
          if (!chosen) return;
          path = chosen;
        }
        if (!path) return;

        const conflict = tabsStateRef.current.tabs.find(
          (candidate) => candidate.id !== tabId && areSamePath(candidate.path, path),
        );
        if (conflict) {
          showAlert(
            mustPickPath ? 'Guardar como' : 'Guardar',
            `La ruta ya está abierta en otra pestaña («${conflict.title}»).`,
          );
          return;
        }

        try {
          await writeDocument(path, text, encoding, lineEnding);
        } catch (error) {
          if (fileErrorCode(error) === 'ansiUnrepresentable') {
            setMessageDialog({
              title: 'Guardar en ANSI',
              message:
                'El documento contiene caracteres que ANSI (Windows-1252) no puede representar. Guárdalo como UTF-8 para no perder datos.',
              actions: [
                {
                  label: 'Guardar en UTF-8',
                  primary: true,
                  onAction: () => {
                    setMessageDialog(null);
                    saveTabRef.current(tabId, false, 'utf-8', path);
                  },
                },
                { label: 'Cancelar', onAction: () => setMessageDialog(null) },
              ],
              onClose: () => setMessageDialog(null),
            });
            return;
          }
          showAlert(
            'No se pudo guardar el archivo',
            `${fileTitleFromPath(path)}: ${fileErrorMessage(error)}`,
          );
          return;
        }

        const contentDirty = editorRef.current?.markSaved(tabId, text) ?? false;
        dispatch({
          type: 'mark-tab-saved',
          tabId,
          path,
          title: fileTitleFromPath(path),
          encoding,
          lineEnding,
          contentDirty,
        });
        rememberRecent(path);
        editorRef.current?.focus();
      } catch (error) {
        showToast(fileErrorMessage(error));
      } finally {
        fileBusyRef.current = false;
      }
    },
    [rememberRecent, showAlert, showToast],
  );

  useEffect(() => {
    saveTabRef.current = (
      tabId: string,
      saveAs: boolean,
      encodingOverride?: TextEncoding,
      forcedPath?: string,
    ) => {
      void saveTabWithEncoding(tabId, saveAs, encodingOverride, forcedPath);
    };
  }, [saveTabWithEncoding]);

  const saveActiveTab = useCallback(
    (saveAs: boolean) => {
      const tab = getActiveTab(tabsStateRef.current);
      void saveTabWithEncoding(tab.id, saveAs);
    },
    [saveTabWithEncoding],
  );

  const handleEncodingChange = useCallback((encoding: TextEncoding) => {
    const tab = getActiveTab(tabsStateRef.current);
    if (tab.encoding === encoding) return;

    const text = editorRef.current?.getText() ?? '';
    if (encoding === 'windows-1252' && !canEncodeWindows1252(text)) {
      setMessageDialog({
        title: 'Codificación ANSI',
        message:
          'Algunos caracteres del documento no se pueden representar en ANSI (Windows-1252). Puedes usar UTF-8 para no perderlos.',
        actions: [
          {
            label: 'Usar UTF-8',
            primary: true,
            onAction: () => {
              setMessageDialog(null);
              dispatch({ type: 'set-tab-encoding', tabId: tab.id, encoding: 'utf-8' });
            },
          },
          {
            label: 'Mantener ANSI',
            onAction: () => {
              setMessageDialog(null);
              dispatch({ type: 'set-tab-encoding', tabId: tab.id, encoding: 'windows-1252' });
            },
          },
        ],
        onClose: () => setMessageDialog(null),
      });
      return;
    }

    dispatch({ type: 'set-tab-encoding', tabId: tab.id, encoding });
  }, []);

  const handleLineEndingChange = useCallback((lineEnding: LineEnding) => {
    const tab = getActiveTab(tabsStateRef.current);
    dispatch({ type: 'set-tab-line-ending', tabId: tab.id, lineEnding });
  }, []);

  const printPlainText = useCallback(() => {
    printCounterRef.current += 1;
    setPrintJob({
      id: printCounterRef.current,
      text: editorRef.current?.getText() ?? '',
      fontFamily: editorSettingsRef.current.fontFamily,
      fontSize: editorSettingsRef.current.fontSize,
    });
  }, []);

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
          dispatch({ type: 'close-active-tab' });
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
        case 'view.theme.system':
          setTheme('system');
          break;
        case 'view.theme.light':
          setTheme('light');
          break;
        case 'view.theme.dark':
          setTheme('dark');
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
          const definition = COMMANDS[commandId];
          showToast(`«${definition.label}» estará disponible en la Fase ${definition.phase}.`);
        }
      }
    },
    [changeZoom, openFilesFromDialog, printPlainText, resetZoom, saveActiveTab, showToast],
  );

  const commands = useMemo(() => {
    const entries = (Object.keys(COMMANDS) as CommandId[]).map((id) => {
      const definition = COMMANDS[id];
      const resolved: ResolvedCommand = {
        ...definition,
        enabled: AVAILABLE_COMMANDS.has(id),
      };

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
  }, [editorSettings.lineNumbers, editorSettings.statusBar, editorSettings.wordWrap, theme]);

  useAppShortcuts(commands, executeCommand, settingsOpen || messageDialog !== null);

  useEffect(() => {
    let disposed = false;
    let unlistenSecond: Unlisten | undefined;
    let unlistenDrop: Unlisten | undefined;

    void getStartupFiles()
      .then((paths) => {
        if (!disposed && paths.length > 0) void openPathsRef.current(paths);
      })
      .catch(() => undefined);

    void onSecondInstanceOpen((payload) => {
      if (!disposed && payload.files.length > 0) void openPathsRef.current(payload.files);
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlistenSecond = stopListening;
      })
      .catch(() => undefined);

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
        if (paths.length > 0) void openPathsRef.current(paths);
      },
    })
      .then((stopListening) => {
        if (disposed) stopListening();
        else unlistenDrop = stopListening;
      })
      .catch(() => undefined);

    return () => {
      disposed = true;
      unlistenSecond?.();
      unlistenDrop?.();
    };
  }, []);

  const handleNewTab = useCallback(() => dispatch({ type: 'new-tab' }), []);
  const handleActivateTab = useCallback(
    (tabId: string) => dispatch({ type: 'activate-tab', tabId }),
    [],
  );
  const handleCloseTab = useCallback((tabId: string) => dispatch({ type: 'close-tab', tabId }), []);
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
          recentFiles={recentFiles}
        />

        <main className="workspace">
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
              onDirtyChange={handleDirtyChange}
              onStatusChange={handleStatusChange}
              ref={editorRef}
              settings={editorSettings}
              tabs={tabsState.tabs}
              zoom={activeZoom}
            />
          </section>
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
            onChangeFontFamily={(fontFamily) =>
              setEditorSettings((current) => ({ ...current, fontFamily }))
            }
            onChangeFontSize={(fontSize) =>
              setEditorSettings((current) => ({ ...current, fontSize }))
            }
            onChangeTheme={setTheme}
            onClose={() => setSettingsOpen(false)}
            theme={theme}
          />
        ) : null}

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
        <pre
          aria-hidden="true"
          className="print-document"
          style={{ fontFamily: printJob.fontFamily, fontSize: `${printJob.fontSize}px` }}
        >
          {printJob.text}
        </pre>
      ) : null}
    </>
  );
}
