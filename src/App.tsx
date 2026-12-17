import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { COMMANDS, type CommandId, type ResolvedCommand } from './app/commands';
import { MenuBar } from './components/MenuBar';
import { ResizeHandles } from './components/ResizeHandles';
import { SettingsDialog } from './components/SettingsDialog';
import { TitleBar } from './components/TitleBar';
import { Toast } from './components/Toast';
import { SuperNotasIcon } from './components/icons';
import { useAppShortcuts } from './hooks/useAppShortcuts';
import { useMaximizedWindow } from './hooks/useMaximizedWindow';
import { useResolvedTheme } from './hooks/useResolvedTheme';
import {
  closeWindow,
  minimizeWindow,
  toggleMaximizeWindow,
  type ThemePreference,
} from './lib/platform';
import { createInitialTabsState, getActiveTab, tabsReducer } from './state/tabs';

const PHASE_ONE_COMMANDS = new Set<CommandId>(
  Object.values(COMMANDS)
    .filter((command) => command.phase === 1)
    .map((command) => command.id),
);

const THEME_COMMAND_BY_PREFERENCE: Record<ThemePreference, CommandId> = {
  system: 'view.theme.system',
  light: 'view.theme.light',
  dark: 'view.theme.dark',
};

const TOAST_DURATION_MS = 2600;

export default function App() {
  const [tabsState, dispatch] = useReducer(tabsReducer, undefined, createInitialTabsState);
  const [theme, setTheme] = useState<ThemePreference>('system');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);

  const toastCounterRef = useRef(0);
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

  const showToast = useCallback((message: string) => {
    toastCounterRef.current += 1;
    setToast({ id: toastCounterRef.current, message });
  }, []);

  const executeCommand = useCallback(
    (commandId: CommandId) => {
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
        default: {
          const definition = COMMANDS[commandId];
          showToast(`«${definition.label}» estará disponible en la Fase ${definition.phase}.`);
        }
      }
    },
    [showToast],
  );

  const commands = useMemo(() => {
    const entries = (Object.keys(COMMANDS) as CommandId[]).map((id) => {
      const definition = COMMANDS[id];
      const resolved: ResolvedCommand = {
        ...definition,
        enabled: PHASE_ONE_COMMANDS.has(id),
      };

      if (definition.checkable) {
        resolved.checked = id === THEME_COMMAND_BY_PREFERENCE[theme];
      }

      return [id, resolved] as const;
    });

    return Object.fromEntries(entries) as Record<CommandId, ResolvedCommand>;
  }, [theme]);

  useAppShortcuts(commands, executeCommand, settingsOpen);

  const activeTab = getActiveTab(tabsState);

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
          <div className="editor-placeholder">
            <SuperNotasIcon size={44} />
            <p className="placeholder-eyebrow">Fase 1 · Shell</p>
            <h1>El editor llega en la Fase 2</h1>
            <p className="placeholder-copy">
              Las pestañas, los menús, los atajos y el tema ya están operativos. El editor de texto
              plano, los archivos y la sesión se añadirán en las próximas fases.
            </p>
            <p className="placeholder-active" data-testid="active-tab-name">
              Pestaña activa: <strong>{activeTab.title}</strong>
            </p>
          </div>
        </section>
      </main>

      {settingsOpen ? (
        <SettingsDialog
          onChangeTheme={setTheme}
          onClose={() => setSettingsOpen(false)}
          theme={theme}
        />
      ) : null}

      {toast ? <Toast message={toast.message} /> : null}
    </div>
  );
}
