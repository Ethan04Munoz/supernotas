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
  previewWidth: number;
  onChangePreviewWidth: (width: number) => void;
  fontFamily: string;
  fontSize: number;
  fonts: string[];
  onChangeFontFamily: (font: string) => void;
  onChangeFontSize: (size: number) => void;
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

export function SettingsDialog({
  theme,
  onChangeTheme,
  startupMode,
  onChangeStartupMode,
  previewWidth,
  onChangePreviewWidth,
  fontFamily,
  fontSize,
  fonts,
  onChangeFontFamily,
  onChangeFontSize,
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

              <p className="settings-description settings-fields-note">
                El zoom se ajusta por pestaña con Ctrl+=, Ctrl+- y Ctrl+0.
              </p>
            </div>
          </section>

          <p className="settings-note">
            El restablecimiento de ajustes y las preferencias de integración llegarán en fases
            posteriores. La codificación y el fin de línea se cambian desde la barra de estado.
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
