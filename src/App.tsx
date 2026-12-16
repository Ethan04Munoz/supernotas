import { useEffect, useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react';
import {
  CloseIcon,
  DialogIcon,
  DropIcon,
  InstanceIcon,
  MaximizeIcon,
  MinimizeIcon,
  MonitorIcon,
  MoonIcon,
  PrintIcon,
  RestoreIcon,
  SunIcon,
  SuperNotasIcon,
  WindowIcon,
} from './components/icons';
import {
  closeWindow,
  getStartupFiles,
  isTauriRuntime,
  isWindowMaximized,
  minimizeWindow,
  onFileDrop,
  onSecondInstanceOpen,
  onWindowResized,
  pickOpenFiles,
  pickSaveFile,
  printWindow,
  startWindowResize,
  toggleMaximizeWindow,
  type ResizeDirection,
  type SecondInstancePayload,
  type ThemePreference,
  type Unlisten,
} from './lib/platform';

const RESIZE_HANDLES = [
  { direction: 'North', className: 'resize-n' },
  { direction: 'South', className: 'resize-s' },
  { direction: 'West', className: 'resize-w' },
  { direction: 'East', className: 'resize-e' },
  { direction: 'NorthWest', className: 'resize-nw' },
  { direction: 'NorthEast', className: 'resize-ne' },
  { direction: 'SouthWest', className: 'resize-sw' },
  { direction: 'SouthEast', className: 'resize-se' },
] as const satisfies ReadonlyArray<{ direction: ResizeDirection; className: string }>;

const THEME_OPTIONS = [
  { value: 'system', label: 'Sistema', Icon: MonitorIcon },
  { value: 'light', label: 'Claro', Icon: SunIcon },
  { value: 'dark', label: 'Oscuro', Icon: MoonIcon },
] as const satisfies ReadonlyArray<{
  value: ThemePreference;
  label: string;
  Icon: typeof SunIcon;
}>;

const PRINT_SAMPLE = [
  'SuperNotas — Prueba de impresión (Fase 0)',
  '',
  'Si puedes leer esto en papel o en un PDF, la impresión de WebView2 funciona.',
  '',
  'Comprobación: acentos, eñes y saltos de línea (á é í ó ú ñ ¿ ¡).',
].join('\n');

const DESKTOP_ONLY_HINT = 'Disponible solo dentro de la aplicación de escritorio.';

function getSystemPrefersDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

function useResolvedTheme(preference: ThemePreference): 'light' | 'dark' {
  const [systemDark, setSystemDark] = useState(getSystemPrefersDark);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;

    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    query.addEventListener('change', handleChange);
    return () => query.removeEventListener('change', handleChange);
  }, []);

  if (preference === 'system') {
    return systemDark ? 'dark' : 'light';
  }

  return preference;
}

function formatError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Ha ocurrido un error inesperado.';
}

function PathList({ paths, emptyLabel }: { paths: string[]; emptyLabel: string }) {
  if (paths.length === 0) {
    return <p className="empty-state">{emptyLabel}</p>;
  }

  return (
    <ul className="path-list">
      {paths.map((path, index) => (
        <li key={`${path}-${index}`}>
          <code>{path}</code>
        </li>
      ))}
    </ul>
  );
}

export default function App() {
  const tauriRuntime = useMemo(() => isTauriRuntime(), []);
  const [theme, setTheme] = useState<ThemePreference>('system');
  const resolvedTheme = useResolvedTheme(theme);

  const [maximized, setMaximized] = useState(false);
  const [startupFiles, setStartupFiles] = useState<string[]>([]);
  const [secondInstanceEvents, setSecondInstanceEvents] = useState<SecondInstancePayload[]>([]);
  const [droppedFiles, setDroppedFiles] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [openResult, setOpenResult] = useState<string[]>([]);
  const [saveResult, setSaveResult] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    if (!tauriRuntime) return;

    let disposed = false;
    const unlisteners: Unlisten[] = [];
    const reportError = (cause: unknown) => {
      if (!disposed) setError(formatError(cause));
    };

    void (async () => {
      try {
        const [files, initialMaximized] = await Promise.all([
          getStartupFiles(),
          isWindowMaximized(),
        ]);

        if (disposed) return;
        setStartupFiles(files);
        setMaximized(initialMaximized);

        const unlistenResize = await onWindowResized(() => {
          void isWindowMaximized()
            .then((value) => {
              if (!disposed) setMaximized(value);
            })
            .catch(reportError);
        });

        const unlistenSecondInstance = await onSecondInstanceOpen((payload) => {
          if (!disposed) {
            setSecondInstanceEvents((previous) => [...previous, payload]);
          }
        });

        const unlistenDrop = await onFileDrop({
          onEnter: () => {
            if (!disposed) setDragActive(true);
          },
          onLeave: () => {
            if (!disposed) setDragActive(false);
          },
          onDrop: (paths) => {
            if (!disposed) {
              setDragActive(false);
              setDroppedFiles((previous) => [...previous, ...paths]);
            }
          },
        });

        unlisteners.push(unlistenResize, unlistenSecondInstance, unlistenDrop);
        if (disposed) {
          unlisteners.splice(0).forEach((unlisten) => unlisten());
        }
      } catch (cause) {
        reportError(cause);
      }
    })();

    return () => {
      disposed = true;
      unlisteners.splice(0).forEach((unlisten) => unlisten());
    };
  }, [tauriRuntime]);

  const runAction = async (action: () => Promise<void>) => {
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(formatError(cause));
    }
  };

  const handleOpenFiles = () =>
    runAction(async () => {
      setNotice(null);
      const files = await pickOpenFiles();
      setOpenResult(files);
      setNotice(
        files.length === 0
          ? 'Apertura cancelada.'
          : `Apertura completada: ${files.length} archivo(s).`,
      );
    });

  const handleSaveFile = () =>
    runAction(async () => {
      setNotice(null);
      const path = await pickSaveFile();
      setSaveResult(path);
      setNotice(path === null ? 'Guardado cancelado.' : 'Ruta de guardado seleccionada.');
    });

  const handlePrint = () =>
    runAction(async () => {
      setNotice('Abriendo el diálogo de impresión…');
      await printWindow();
      setNotice('Prueba de impresión enviada al sistema.');
    });

  const handleResizeMouseDown = (
    event: ReactMouseEvent<HTMLDivElement>,
    direction: ResizeDirection,
  ) => {
    if (event.button !== 0 || !tauriRuntime) return;
    event.preventDefault();
    void runAction(() => startWindowResize(direction));
  };

  return (
    <>
      <div className="app-shell" data-testid="app-shell">
        {RESIZE_HANDLES.map((handle) => (
          <div
            aria-hidden="true"
            className={`resize-handle ${handle.className}`}
            key={handle.direction}
            onMouseDown={(event) => handleResizeMouseDown(event, handle.direction)}
          />
        ))}

        <header className="titlebar">
          <div className="titlebar-brand">
            <SuperNotasIcon size={20} />
            <span className="titlebar-name">SuperNotas</span>
            <span className="phase-pill">Fase 0</span>
          </div>
          <div className="titlebar-drag-region" data-tauri-drag-region aria-hidden="true" />
          <div className="window-controls">
            <button
              aria-label="Minimizar"
              className="caption-button"
              disabled={!tauriRuntime}
              onClick={() => void runAction(minimizeWindow)}
              title={tauriRuntime ? 'Minimizar' : DESKTOP_ONLY_HINT}
              type="button"
            >
              <MinimizeIcon />
            </button>
            <button
              aria-label={maximized ? 'Restaurar' : 'Maximizar'}
              className="caption-button"
              disabled={!tauriRuntime}
              onClick={() => void runAction(toggleMaximizeWindow)}
              title={tauriRuntime ? (maximized ? 'Restaurar' : 'Maximizar') : DESKTOP_ONLY_HINT}
              type="button"
            >
              {maximized ? <RestoreIcon /> : <MaximizeIcon />}
            </button>
            <button
              aria-label="Cerrar"
              className="caption-button caption-close"
              disabled={!tauriRuntime}
              onClick={() => void runAction(closeWindow)}
              title={tauriRuntime ? 'Cerrar' : DESKTOP_ONLY_HINT}
              type="button"
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        <main className="app-content">
          <section className="hero">
            <div className="hero-copy">
              <p className="eyebrow">Validación técnica</p>
              <h1>Fase 0 · Base de SuperNotas</h1>
              <p className="lead">
                Comprobación de los cinco riesgos técnicos antes de construir la interfaz
                definitiva: barra de título propia, diálogos nativos, arrastrar y soltar, instancia
                única e impresión desde WebView2.
              </p>
            </div>

            <div className="hero-controls">
              <div
                className="runtime-chip"
                data-runtime={tauriRuntime ? 'tauri' : 'browser'}
                data-testid="runtime-chip"
              >
                <span className="status-dot" />
                {tauriRuntime ? 'Ejecutando en Tauri' : 'Modo navegador (sin Tauri)'}
              </div>
              <div aria-label="Tema" className="theme-switch" role="group">
                {THEME_OPTIONS.map(({ value, label, Icon }) => (
                  <button
                    aria-pressed={theme === value}
                    className="theme-option"
                    key={value}
                    onClick={() => setTheme(value)}
                    type="button"
                  >
                    <Icon size={14} />
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {error ? (
            <div className="banner banner-error" role="alert">
              {error}
            </div>
          ) : notice ? (
            <div className="banner banner-info" role="status">
              {notice}
            </div>
          ) : null}

          <section aria-label="Pruebas técnicas" className="card-grid">
            <article className="card">
              <header className="card-header">
                <span className="card-icon">
                  <WindowIcon />
                </span>
                <div>
                  <h2>Ventana y barra de título</h2>
                  <p>Ventana sin marco nativo con controles propios al estilo Windows 11.</p>
                </div>
                <span className="badge" data-testid="maximized-state">
                  {maximized ? 'Maximizada' : 'Normal'}
                </span>
              </header>
              <ul className="hint-list">
                <li>Arrastra la zona libre de la barra superior para mover la ventana.</li>
                <li>Haz doble clic en esa zona para maximizar o restaurar.</li>
                <li>Redimensiona desde cualquier borde o esquina.</li>
                <li>Prueba los botones minimizar, maximizar/restaurar y cerrar.</li>
              </ul>
            </article>

            <article className="card">
              <header className="card-header">
                <span className="card-icon">
                  <DialogIcon />
                </span>
                <div>
                  <h2>Diálogos nativos</h2>
                  <p>Apertura múltiple y guardado mediante el plugin de diálogos de Tauri.</p>
                </div>
              </header>
              <div className="button-row">
                <button
                  className="button"
                  data-testid="open-dialog-button"
                  disabled={!tauriRuntime}
                  onClick={() => void handleOpenFiles()}
                  title={tauriRuntime ? undefined : DESKTOP_ONLY_HINT}
                  type="button"
                >
                  Abrir archivo…
                </button>
                <button
                  className="button"
                  data-testid="save-dialog-button"
                  disabled={!tauriRuntime}
                  onClick={() => void handleSaveFile()}
                  title={tauriRuntime ? undefined : DESKTOP_ONLY_HINT}
                  type="button"
                >
                  Guardar como…
                </button>
              </div>
              <div className="result-block" data-testid="open-result">
                <span className="result-label">Resultado de apertura</span>
                <PathList paths={openResult} emptyLabel="Sin selección todavía." />
              </div>
              <div className="result-block" data-testid="save-result">
                <span className="result-label">Resultado de guardado</span>
                {saveResult ? (
                  <code className="path-line">{saveResult}</code>
                ) : (
                  <p className="empty-state">Sin ruta seleccionada todavía.</p>
                )}
              </div>
            </article>

            <article className="card">
              <header className="card-header">
                <span className="card-icon">
                  <DropIcon />
                </span>
                <div>
                  <h2>Arrastrar y soltar</h2>
                  <p>Eventos nativos de soltar archivos sobre la ventana.</p>
                </div>
              </header>
              <div
                className={`drop-zone${dragActive ? ' drop-zone-active' : ''}`}
                data-testid="drop-zone"
              >
                <DropIcon size={22} />
                <strong>
                  {dragActive ? 'Suelta los archivos ahora' : 'Arrastra archivos aquí'}
                </strong>
                <span>Se muestran las rutas recibidas, sin abrirlos todavía.</span>
              </div>
              <div className="result-block" data-testid="dropped-files">
                <span className="result-label">Archivos soltados</span>
                <PathList paths={droppedFiles} emptyLabel="Sin archivos soltados todavía." />
              </div>
            </article>

            <article className="card">
              <header className="card-header">
                <span className="card-icon">
                  <InstanceIcon />
                </span>
                <div>
                  <h2>Instancia única</h2>
                  <p>Una segunda ejecución con archivos se redirige a esta ventana.</p>
                </div>
              </header>
              <div className="result-block">
                <span className="result-label">Archivos recibidos al arrancar</span>
                <PathList
                  paths={startupFiles}
                  emptyLabel="Sin archivos en los argumentos iniciales."
                />
              </div>
              <div className="result-block" data-testid="second-instance-events">
                <span className="result-label">Eventos de segunda instancia</span>
                {secondInstanceEvents.length === 0 ? (
                  <p className="empty-state">Sin eventos todavía.</p>
                ) : (
                  <ul className="path-list">
                    {secondInstanceEvents.map((event, index) => (
                      <li key={`${event.cwd}-${index}`}>
                        <code>
                          {event.files.length > 0 ? event.files.join(', ') : '(sin archivos)'}
                        </code>
                        <span className="event-cwd">cwd: {event.cwd}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="hint">
                Con la app abierta, ejecuta <code>supernotas.exe &quot;ruta\archivo.txt&quot;</code>{' '}
                y la segunda instancia debe cerrarse y aparecer aquí.
              </p>
            </article>

            <article className="card card-wide">
              <header className="card-header">
                <span className="card-icon">
                  <PrintIcon />
                </span>
                <div>
                  <h2>Impresión WebView2</h2>
                  <p>
                    Llamada al diálogo de impresión del sistema mediante la API nativa de Tauri.
                  </p>
                </div>
                <button
                  className="button button-accent"
                  data-testid="print-button"
                  disabled={!tauriRuntime}
                  onClick={() => void handlePrint()}
                  title={tauriRuntime ? undefined : DESKTOP_ONLY_HINT}
                  type="button"
                >
                  <PrintIcon size={15} />
                  Imprimir prueba
                </button>
              </header>
              <div className="print-preview">
                <span className="result-label">Contenido de la prueba</span>
                <pre>{PRINT_SAMPLE}</pre>
              </div>
            </article>
          </section>

          <footer className="phase-footer">
            <span>SuperNotas 0.1.0 · Fase 0 de 6</span>
            <span>
              {tauriRuntime
                ? 'Tauri 2 + React + TypeScript'
                : 'Vista de navegador: los botones nativos están desactivados.'}
            </span>
          </footer>
        </main>
      </div>

      <pre className="print-sample">{PRINT_SAMPLE}</pre>
    </>
  );
}
