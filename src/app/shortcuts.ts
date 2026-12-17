export interface Shortcut {
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

export interface ShortcutEvent {
  key: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  isComposing?: boolean;
}

const NAMED_KEYS: Record<string, string> = {
  tab: 'Tab',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  delete: 'Delete',
  backspace: 'Backspace',
  escape: 'Escape',
  enter: 'Enter',
  home: 'Home',
  end: 'End',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
};

const KEY_LABELS: Record<string, string> = {
  Delete: 'Supr',
  Escape: 'Esc',
  Backspace: 'Retroceso',
  Enter: 'Intro',
};

export function normalizeKey(rawKey: string): string {
  const named = NAMED_KEYS[rawKey.toLowerCase()];
  if (named) return named;

  const lower = rawKey.toLowerCase();
  if (/^f\d{1,2}$/.test(lower)) return lower.toUpperCase();
  if (rawKey.length === 1) return rawKey.toUpperCase();
  return rawKey;
}

/**
 * Parses shortcuts such as `Ctrl+N`, `Ctrl+Shift+Tab`, `Alt+F4` or `Ctrl+,`.
 */
export function parseShortcut(text: string): Shortcut {
  const parts = text.split('+').map((part) => part.trim());
  const rawKey = parts.pop();

  if (!rawKey) {
    throw new Error(`Atajo vacío o incompleto: "${text}"`);
  }

  const shortcut: Shortcut = { ctrl: false, shift: false, alt: false, key: normalizeKey(rawKey) };

  for (const modifier of parts) {
    switch (modifier.toLowerCase()) {
      case 'ctrl':
      case 'control':
        shortcut.ctrl = true;
        break;
      case 'shift':
        shortcut.shift = true;
        break;
      case 'alt':
        shortcut.alt = true;
        break;
      default:
        throw new Error(`Modificador desconocido "${modifier}" en el atajo "${text}"`);
    }
  }

  return shortcut;
}

export function formatShortcut(shortcut: Shortcut): string {
  const parts: string[] = [];
  if (shortcut.ctrl) parts.push('Ctrl');
  if (shortcut.shift) parts.push('Shift');
  if (shortcut.alt) parts.push('Alt');

  parts.push(KEY_LABELS[shortcut.key] ?? shortcut.key);
  return parts.join('+');
}

/** ARIA `aria-keyshortcuts` notation for assistive technologies. */
export function formatAriaShortcut(shortcut: Shortcut): string {
  const parts: string[] = [];
  if (shortcut.ctrl) parts.push('Control');
  if (shortcut.shift) parts.push('Shift');
  if (shortcut.alt) parts.push('Alt');

  parts.push(shortcut.key === ' ' ? 'Space' : shortcut.key);
  return parts.join('+');
}

export function eventMatchesShortcut(event: ShortcutEvent, shortcut: Shortcut): boolean {
  if (event.isComposing || event.metaKey) return false;

  return (
    event.ctrlKey === shortcut.ctrl &&
    event.shiftKey === shortcut.shift &&
    event.altKey === shortcut.alt &&
    normalizeKey(event.key) === shortcut.key
  );
}

export interface ShortcutBinding {
  commandId: string;
  shortcut: Shortcut;
}

export function createShortcutBindings(
  commands: ReadonlyArray<{ id: string; scope: string; shortcuts: Shortcut[] }>,
): ShortcutBinding[] {
  return commands.flatMap((command) =>
    command.scope === 'app'
      ? command.shortcuts.map((shortcut) => ({ commandId: command.id, shortcut }))
      : [],
  );
}

export function findShortcut(
  event: ShortcutEvent,
  bindings: ReadonlyArray<ShortcutBinding>,
): ShortcutBinding | null {
  for (const binding of bindings) {
    if (eventMatchesShortcut(event, binding.shortcut)) {
      return binding;
    }
  }
  return null;
}
