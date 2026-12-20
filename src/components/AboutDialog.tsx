import { useEffect, useRef, type KeyboardEvent } from 'react';
import { APP_DESCRIPTION, APP_NAME, APP_VERSION } from '../app/version';
import { CloseIcon, SuperNotasIcon } from './icons';

interface AboutDialogProps {
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
  'button:not(:disabled)',
  'input:not(:disabled)',
  'select:not(:disabled)',
  '[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function AboutDialog({ onClose }: AboutDialogProps) {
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
        aria-describedby="about-description"
        aria-labelledby="about-title"
        aria-modal="true"
        className="settings-dialog about-dialog"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="dialog-header">
          <h2 id="about-title">Acerca de {APP_NAME}</h2>
          <button
            aria-label="Cerrar Acerca de"
            className="dialog-close-button"
            data-autofocus
            onClick={onClose}
            title="Cerrar"
            type="button"
          >
            <CloseIcon size={14} />
          </button>
        </header>

        <div className="dialog-body about-body">
          <div className="about-hero">
            <SuperNotasIcon size={56} />
            <div>
              <p className="about-product">{APP_NAME}</p>
              <p className="about-version" data-testid="about-version">
                Versión {APP_VERSION}
              </p>
            </div>
          </div>

          <p className="about-text" id="about-description">
            {APP_DESCRIPTION}
          </p>

          <dl className="about-details">
            <div>
              <dt>Incluye</dt>
              <dd>
                Pestañas, sesión persistente, archivos con codificaciones y saltos de línea,
                búsqueda y reemplazo, vista previa Markdown e impresión.
              </dd>
            </div>
            <div>
              <dt>Privacidad</dt>
              <dd>
                La sesión, los borradores y los ajustes se guardan solo en este equipo. SuperNotas
                no envía información a Internet ni se actualiza automáticamente.
              </dd>
            </div>
            <div>
              <dt>Tecnología</dt>
              <dd>
                Tauri 2, Rust, React, TypeScript, CodeMirror, markdown-it, highlight.js y DOMPurify.
              </dd>
            </div>
          </dl>
        </div>

        <footer className="dialog-footer">
          <button className="button button-primary" onClick={onClose} type="button">
            Cerrar
          </button>
        </footer>
      </div>
    </div>
  );
}
