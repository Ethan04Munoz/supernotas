import { useEffect, useRef, type KeyboardEvent } from 'react';
import { clampFontSize, FONT_SIZE_MAX, FONT_SIZE_MIN } from '../editor/fonts';
import type { StartupMode } from '../session/types';
import type { ThemePreference } from '../lib/platform';
import { CloseIcon, MonitorIcon, MoonIcon, SunIcon } from './icons';

const THEME_OPTIONS = [
  { value: 'system', label: 'Sistema', Icon: MonitorIcon },
  { value: 'light', label: 'Claro', Icon: SunIcon },
  { value: 'dark', label: 'Oscuro', Icon: MoonIcon },
] as const satisfies ReadonlyArray<{
  value: ThemePreference;
  label: string;
  Icon: typeof SunIcon;
}>;

interface SettingsDialogProps {
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  startupMode: StartupMode;
  onChangeStartupMode: (mode: StartupMode) => void;
  wordWrap: boolean;
  onChangeWordWrap: (value: boolean) => void;
  lineNumbers: boolean;
  onChangeLineNumbers: (value: boolean) => void;
  statusBar: boolean;
  onChangeStatusBar: (value: boolean) => void;
  previewWidth: number;
  onChangePreviewWidth: (width: number) => void;
  fontFamily: string;
  fontSize: number;
  fonts: string[];
  onChangeFontFamily: (font: string) => void;
  onChangeFontSize: (size: number) => void;
  onOpenDefaultApps: () => void;
  onResetSettings: () => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

interface ToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}

function ToggleRow({ id, label, description, checked, onChange }: ToggleRowProps) {
  const labelId = `${id}-label`;
  const descriptionId = `${id}-description`;
  return (
    <div className="settings-toggle">
      <div className="settings-toggle-text">
        <label className="settings-toggle-label" htmlFor={id} id={labelId}>
          {label}
        </label>
        <span className="settings-toggle-description" id={descriptionId}>
          {description}
        </span>
      </div>
      <input
        aria-describedby={descriptionId}
        checked={checked}
        className="settings-toggle-input"
        id={id}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
    </div>
  );
}

export function SettingsDialog({
  theme,
  onChangeTheme,
  startupMode,
  onChangeStartupMode,
  wordWrap,
  onChangeWordWrap,
  lineNumbers,
  onChangeLineNumbers,
  statusBar,
  onChangeStatusBar,
  previewWidth,
  onChangePreviewWidth,
  fontFamily,
  fontSize,
  fonts,
  onChangeFontFamily,
  onChangeFontSize,
  onOpenDefaultApps,
  onResetSettings,
  onClose,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const fontOptions = Array.from(new Set([fontFamily, ...fonts])).sort((a, b) =>
    a.localeCompare(b, 'es', { sensitivity: 'base' }),
  );

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    const initialFocus = dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? dialog;
    initialFocus?.focus();

    return () => {
      previousFocusRef.current?.focus();
    };
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key !== 'Tab') return;

    const dialog = dialogRef.current;
    if (!dialog) return;

    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
      .filter((element) => element.tabIndex >= 0)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (event.shiftKey) {
      if (document.activeElement === first || !dialog.contains(document.activeElement)) {
        event.preventDefault();
        last.focus();
      }
    } else if (document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        aria-labelledby="settings-title"
        aria-modal="true"
        className="settings-dialog"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="dialog-header">
          <h2 id="settings-title">Ajustes</h2>
          <button
            aria-label="Cerrar ajustes"
            className="dialog-close-button"
            data-autofocus
            onClick={onClose}
            title="Cerrar"
            type="button"
          >
            <CloseIcon size={14} />
          </button>
        </header>

        <div className="dialog-body">
          <section aria-labelledby="settings-appearance-title" className="settings-section">
            <h3 id="settings-appearance-title">Apariencia</h3>
            <div className="settings-card">
              <fieldset className="theme-fieldset">
                <legend>Tema</legend>
                <p className="settings-description">
                  «Sistema» sigue la configuración de Windows. El cambio se aplica al instante.
                </p>
                <div className="theme-segmented">
                  {THEME_OPTIONS.map(({ value, label, Icon }) => (
                    <label className="segmented-option" key={value}>
                      <input
                        checked={theme === value}
                        className="segmented-input"
                        name="theme"
                        onChange={() => onChangeTheme(value)}
                        type="radio"
                        value={value}
                      />
                      <span className="segmented-surface">
                        <Icon size={15} />
                        {label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </section>

          <section aria-labelledby="settings-startup-title" className="settings-section">
            <h3 id="settings-startup-title">Inicio</h3>
            <div className="settings-card settings-fields">
              <div className="settings-field">
                <label htmlFor="settings-startup">Al iniciar</label>
                <select
                  id="settings-startup"
                  onChange={(event) => onChangeStartupMode(event.target.value as StartupMode)}
                  value={startupMode}
                >
                  <option value="continue">Continuar la sesión anterior</option>
                  <option value="blank">Iniciar con una pestaña en blanco</option>
                </select>
              </div>

              {startupMode === 'blank' ? (
                <p className="settings-warning" role="note">
                  Los borradores de la sesión actual se descartarán en el próximo inicio.
                </p>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="settings-editor-title" className="settings-section">
            <h3 id="settings-editor-title">Editor</h3>
            <div className="settings-card settings-fields">
              <div className="settings-field">
                <label htmlFor="settings-font-family">Fuente</label>
                <select
                  id="settings-font-family"
                  onChange={(event) => onChangeFontFamily(event.target.value)}
                  value={fontFamily}
                >
                  {fontOptions.map((font) => (
                    <option key={font} value={font}>
                      {font}
                    </option>
                  ))}
                </select>
              </div>

              <div className="settings-field">
                <label htmlFor="settings-font-size">Tamaño</label>
                <input
                  id="settings-font-size"
                  max={FONT_SIZE_MAX}
                  min={FONT_SIZE_MIN}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (event.target.value !== '' && Number.isFinite(value)) {
                      onChangeFontSize(clampFontSize(value));
                    }
                  }}
                  step={1}
                  type="number"
                  value={fontSize}
                />
              </div>

              <fieldset className="settings-options-fieldset">
                <legend>Opciones de edición</legend>
                <ToggleRow
                  checked={wordWrap}
                  description="Divide las líneas largas para ajustarlas al ancho disponible."
                  id="settings-word-wrap"
                  label="Ajuste de línea"
                  onChange={onChangeWordWrap}
                />
                <ToggleRow
                  checked={lineNumbers}
                  description="Muestra la numeración de líneas a la izquierda del texto."
                  id="settings-line-numbers"
                  label="Números de línea"
                  onChange={onChangeLineNumbers}
                />
                <ToggleRow
                  checked={statusBar}
                  description="Muestra la barra inferior con posición, zoom, codificación y fin de línea."
                  id="settings-status-bar"
                  label="Barra de estado"
                  onChange={onChangeStatusBar}
                />
              </fieldset>

              <p className="settings-description settings-fields-note">
                El zoom se ajusta por pestaña con Ctrl+=, Ctrl+- y Ctrl+0.
              </p>
            </div>
          </section>

          <section aria-labelledby="settings-preview-title" className="settings-section">
            <h3 id="settings-preview-title">Vista previa de Markdown</h3>
            <div className="settings-card settings-fields">
              <div className="settings-field">
                <label htmlFor="settings-preview-width">Ancho</label>
                <div className="settings-range-field">
                  <input
                    id="settings-preview-width"
                    max={75}
                    min={25}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) onChangePreviewWidth(value / 100);
                    }}
                    step={1}
                    type="range"
                    value={Math.round(previewWidth * 100)}
                  />
                  <span data-testid="settings-preview-width-value">
                    {Math.round(previewWidth * 100)} %
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section aria-labelledby="settings-integration-title" className="settings-section">
            <h3 id="settings-integration-title">Integración con Windows</h3>
            <div className="settings-card settings-fields">
              <p
                className="settings-description settings-description-tight"
                id="settings-integration-description"
              >
                Al instalar, SuperNotas se añade a la lista «Abrir con» para archivos `.txt` sin
                cambiar la aplicación predeterminada. Para elegir SuperNotas como aplicación
                predeterminada, abre Aplicaciones predeterminadas de Windows; el Bloc de notas
                clásico no se modifica.
              </p>
              <div className="settings-action-row">
                <button
                  aria-describedby="settings-integration-description"
                  className="button"
                  onClick={onOpenDefaultApps}
                  title="Abrir la página de aplicaciones predeterminadas de Windows"
                  type="button"
                >
                  Abrir aplicaciones predeterminadas
                </button>
              </div>
            </div>
          </section>

          <section aria-labelledby="settings-reset-title" className="settings-section">
            <h3 id="settings-reset-title">Restablecer</h3>
            <div className="settings-card settings-fields">
              <p
                className="settings-description settings-description-tight"
                id="settings-reset-description"
              >
                Restaura apariencia, inicio, opciones del editor y ancho de vista previa a sus
                valores predeterminados. No cierra pestañas ni borra archivos, borradores o
                asociaciones de Windows.
              </p>
              <div className="settings-action-row">
                <button
                  aria-describedby="settings-reset-description"
                  className="button"
                  onClick={onResetSettings}
                  type="button"
                >
                  Restablecer ajustes…
                </button>
              </div>
            </div>
          </section>

          <p className="settings-note">
            La codificación y el fin de línea se cambian desde la barra de estado. Los datos de
            sesión y ajustes se guardan solo en este equipo.
          </p>
        </div>

        <footer className="dialog-footer">
          <button className="button" onClick={onClose} type="button">
            Cerrar
          </button>
        </footer>
      </div>
    </div>
  );
}
