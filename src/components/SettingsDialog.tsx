import { useEffect, useRef, type KeyboardEvent } from 'react';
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

export function SettingsDialog({ theme, onChangeTheme, onClose }: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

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

          <p className="settings-note">
            Los ajustes de inicio, fuente y editor se añadirán en las siguientes fases.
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
