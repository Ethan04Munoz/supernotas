import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { COMMANDS, type CommandId, type ResolvedCommand } from './app/commands';
import { MenuBar } from './components/MenuBar';
import { ResizeHandles } from './components/ResizeHandles';
import { SettingsDialog } from './components/SettingsDialog';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { Toast } from './components/Toast';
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
import { useAppShortcuts } from './hooks/useAppShortcuts';
import { useMaximizedWindow } from './hooks/useMaximizedWindow';
import { useResolvedTheme } from './hooks/useResolvedTheme';
import {
  closeWindow,
  listSystemFonts,
  minimizeWindow,
  toggleMaximizeWindow,
  type ThemePreference,
} from './lib/platform';
import { createInitialTabsState, getActiveTab, tabsReducer } from './state/tabs';

const AVAILABLE_COMMANDS = new Set<CommandId>(
  Object.values(COMMANDS)
    .filter((command) => command.phase <= 2)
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

  const toastCounterRef = useRef(0);
  const editorRef = useRef<EditorPaneHandle>(null);
  const resolvedTheme = useResolvedTheme(theme);
  const maximized = useMaximizedWindow();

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

  const showToast = useCallback((message: string) => {
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, message });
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
    [changeZoom, resetZoom, showToast],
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

  useAppShortcuts(commands, executeCommand, settingsOpen);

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

      <MenuBar commands={commands} onCommand={executeCommand} />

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
        <StatusBar encoding="UTF-8" lineEnding="CRLF" status={status} zoom={activeZoom} />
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

      {toast ? <Toast message={toast.message} /> : null}
    </div>
  );
}
