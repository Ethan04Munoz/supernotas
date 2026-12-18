import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { CloseIcon } from './icons';

export interface MessageDialogAction {
  label: string;
  primary?: boolean;
  onAction: () => void;
}

interface MessageDialogProps {
  title: string;
  message: ReactNode;
  actions: MessageDialogAction[];
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = 'button:not(:disabled), [href], input:not(:disabled), [tabindex]';

export function MessageDialog({ title, message, actions, onClose }: MessageDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    const initial =
      dialog?.querySelector<HTMLButtonElement>('[data-primary="true"]') ??
      dialog?.querySelector<HTMLButtonElement>('.dialog-footer button');
    initial?.focus();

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
        aria-describedby="message-dialog-message"
        aria-labelledby="message-dialog-title"
        aria-modal="true"
        className="settings-dialog message-dialog"
        onKeyDown={handleKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <header className="dialog-header">
          <h2 id="message-dialog-title">{title}</h2>
          <button
            aria-label="Cerrar aviso"
            className="dialog-close-button"
            onClick={onClose}
            title="Cerrar"
            type="button"
          >
            <CloseIcon size={14} />
          </button>
        </header>

        <div className="dialog-body message-dialog-body">
          <p className="message-dialog-text" id="message-dialog-message">
            {message}
          </p>
        </div>

        <footer className="dialog-footer">
          {actions.map((action) => (
            <button
              className={`button${action.primary ? ' button-primary' : ''}`}
              data-primary={action.primary ? 'true' : undefined}
              key={action.label}
              onClick={action.onAction}
              type="button"
            >
              {action.label}
            </button>
          ))}
        </footer>
      </div>
    </div>
  );
}
