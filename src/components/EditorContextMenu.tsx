import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';

export type EditorMenuCommand =
  'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'delete' | 'selectAll' | 'find';

interface MenuEntry {
  type: 'command';
  command: EditorMenuCommand;
  label: string;
  shortcut?: string;
  needsSelection?: boolean;
}

type MenuItem = MenuEntry | { type: 'separator' };

const ITEMS: MenuItem[] = [
  { type: 'command', command: 'undo', label: 'Deshacer', shortcut: 'Ctrl+Z' },
  { type: 'command', command: 'redo', label: 'Rehacer', shortcut: 'Ctrl+Y' },
  { type: 'separator' },
  { type: 'command', command: 'cut', label: 'Cortar', shortcut: 'Ctrl+X', needsSelection: true },
  { type: 'command', command: 'copy', label: 'Copiar', shortcut: 'Ctrl+C', needsSelection: true },
  { type: 'command', command: 'paste', label: 'Pegar', shortcut: 'Ctrl+V' },
  { type: 'command', command: 'delete', label: 'Eliminar', shortcut: 'Supr' },
  { type: 'separator' },
  { type: 'command', command: 'selectAll', label: 'Seleccionar todo', shortcut: 'Ctrl+A' },
  { type: 'separator' },
  { type: 'command', command: 'find', label: 'Buscar…', shortcut: 'Ctrl+F' },
];

interface EditorContextMenuProps {
  x: number;
  y: number;
  hasSelection: boolean;
  onCommand: (command: EditorMenuCommand) => void;
  onClose: () => void;
}

export function EditorContextMenu({
  x,
  y,
  hasSelection,
  onCommand,
  onClose,
}: EditorContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;

    const bounds = menu.getBoundingClientRect();
    const margin = 4;
    setPosition({
      left: Math.max(margin, Math.min(x, window.innerWidth - bounds.width - margin)),
      top: Math.max(margin, Math.min(y, window.innerHeight - bounds.height - margin)),
    });
  }, [x, y]);

  useEffect(() => {
    menuRef.current?.querySelector<HTMLButtonElement>('.context-menu-item:not(:disabled)')?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onClose();
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', onClose);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home') return;

    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('.context-menu-item:not(:disabled)') ??
        [],
    );
    if (items.length === 0) return;

    event.preventDefault();
    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    let nextIndex: number;

    if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % items.length;
    else nextIndex = (currentIndex - 1 + items.length) % items.length;

    items[nextIndex].focus();
  };

  return (
    <div
      aria-label="Menú contextual del editor"
      className="context-menu"
      onKeyDown={handleMenuKeyDown}
      ref={menuRef}
      role="menu"
      style={{ left: position.left, top: position.top }}
    >
      {ITEMS.map((item, index) => {
        if (item.type === 'separator') {
          return (
            <div className="context-menu-separator" key={`separator-${index}`} role="separator" />
          );
        }

        const disabled = Boolean(item.needsSelection) && !hasSelection;

        return (
          <button
            aria-keyshortcuts={item.shortcut}
            className="context-menu-item"
            disabled={disabled}
            key={item.command}
            onClick={() => onCommand(item.command)}
            role="menuitem"
            tabIndex={-1}
            type="button"
          >
            <span className="context-menu-label">{item.label}</span>
            {item.shortcut ? (
              <span aria-hidden="true" className="context-menu-shortcut">
                {item.shortcut}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
