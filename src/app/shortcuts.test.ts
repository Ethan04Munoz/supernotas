import { describe, expect, it } from 'vitest';
import { COMMANDS } from './commands';
import { MENUS } from './menus';
import {
  createShortcutBindings,
  eventMatchesShortcut,
  findShortcut,
  formatAriaShortcut,
  formatShortcut,
  parseShortcut,
  type ShortcutEvent,
} from './shortcuts';

function keyEvent(key: string, overrides: Partial<ShortcutEvent> = {}): ShortcutEvent {
  return {
    key,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    ...overrides,
  };
}

describe('shortcut parsing and formatting', () => {
  it('parses modifiers and normalizes key names', () => {
    expect(parseShortcut('ctrl+shift+tab')).toEqual({
      ctrl: true,
      shift: true,
      alt: false,
      key: 'Tab',
    });
    expect(parseShortcut('Alt+F4')).toEqual({ ctrl: false, shift: false, alt: true, key: 'F4' });
    expect(parseShortcut('Ctrl+,')).toEqual({ ctrl: true, shift: false, alt: false, key: ',' });
    expect(parseShortcut('Ctrl+9')).toEqual({
      ctrl: true,
      shift: false,
      alt: false,
      key: '9',
    });
    expect(parseShortcut('Delete')).toEqual({
      ctrl: false,
      shift: false,
      alt: false,
      key: 'Delete',
    });
  });

  it('rejects malformed shortcuts', () => {
    expect(() => parseShortcut('Ctrl+')).toThrow(/incompleto/);
    expect(() => parseShortcut('Meta+N')).toThrow(/Modificador desconocido/);
  });

  it('formats labels for the UI and ARIA', () => {
    expect(formatShortcut(parseShortcut('Ctrl+Shift+S'))).toBe('Ctrl+Shift+S');
    expect(formatShortcut(parseShortcut('Delete'))).toBe('Supr');
    expect(formatShortcut(parseShortcut('Alt+F4'))).toBe('Alt+F4');
    expect(formatShortcut(parseShortcut('Ctrl+,'))).toBe('Ctrl+,');
    expect(formatAriaShortcut(parseShortcut('Ctrl+Shift+Tab'))).toBe('Control+Shift+Tab');
    expect(formatAriaShortcut(parseShortcut('Delete'))).toBe('Delete');
  });
});

describe('shortcut matching', () => {
  const selectAll = parseShortcut('Ctrl+A');

  it('requires an exact modifier match', () => {
    expect(eventMatchesShortcut(keyEvent('a', { ctrlKey: true }), selectAll)).toBe(true);
    expect(eventMatchesShortcut(keyEvent('A', { ctrlKey: true }), selectAll)).toBe(true);
    expect(eventMatchesShortcut(keyEvent('a', { ctrlKey: true, shiftKey: true }), selectAll)).toBe(
      false,
    );
    expect(eventMatchesShortcut(keyEvent('a'), selectAll)).toBe(false);
    expect(eventMatchesShortcut(keyEvent('a', { ctrlKey: true, altKey: true }), selectAll)).toBe(
      false,
    );
    expect(eventMatchesShortcut(keyEvent('a', { ctrlKey: true, metaKey: true }), selectAll)).toBe(
      false,
    );
    expect(
      eventMatchesShortcut(keyEvent('a', { ctrlKey: true, isComposing: true }), selectAll),
    ).toBe(false);
  });

  it('finds bindings without leaking editor-scoped shortcuts', () => {
    const bindings = createShortcutBindings(Object.values(COMMANDS));

    expect(findShortcut(keyEvent('n', { ctrlKey: true }), bindings)?.commandId).toBe('tab.new');
    expect(findShortcut(keyEvent('t', { ctrlKey: true }), bindings)?.commandId).toBe('tab.new');
    expect(findShortcut(keyEvent('w', { ctrlKey: true }), bindings)?.commandId).toBe('tab.close');
    expect(findShortcut(keyEvent('Tab', { ctrlKey: true }), bindings)?.commandId).toBe('tab.next');
    expect(
      findShortcut(keyEvent('Tab', { ctrlKey: true, shiftKey: true }), bindings)?.commandId,
    ).toBe('tab.previous');
    expect(findShortcut(keyEvent('PageDown', { ctrlKey: true }), bindings)?.commandId).toBe(
      'tab.next',
    );
    expect(findShortcut(keyEvent('PageUp', { ctrlKey: true }), bindings)?.commandId).toBe(
      'tab.previous',
    );
    expect(findShortcut(keyEvent('1', { ctrlKey: true }), bindings)?.commandId).toBe(
      'tab.select.1',
    );
    expect(findShortcut(keyEvent('9', { ctrlKey: true }), bindings)?.commandId).toBe(
      'tab.select.last',
    );
    expect(findShortcut(keyEvent(',', { ctrlKey: true }), bindings)?.commandId).toBe(
      'app.settings',
    );
    expect(findShortcut(keyEvent('F4', { altKey: true }), bindings)?.commandId).toBe('app.exit');

    // Reserved application shortcuts for upcoming phases.
    expect(findShortcut(keyEvent('s', { ctrlKey: true }), bindings)?.commandId).toBe('file.save');
    expect(
      findShortcut(keyEvent('s', { ctrlKey: true, shiftKey: true }), bindings)?.commandId,
    ).toBe('file.saveAs');
    expect(findShortcut(keyEvent('o', { ctrlKey: true }), bindings)?.commandId).toBe('file.open');
    expect(findShortcut(keyEvent('p', { ctrlKey: true }), bindings)?.commandId).toBe('file.print');
    expect(findShortcut(keyEvent('f', { ctrlKey: true }), bindings)?.commandId).toBe('edit.find');
    expect(findShortcut(keyEvent('h', { ctrlKey: true }), bindings)?.commandId).toBe(
      'edit.replace',
    );
    expect(findShortcut(keyEvent('F3'), bindings)?.commandId).toBe('edit.findNext');
    expect(findShortcut(keyEvent('F3', { shiftKey: true }), bindings)?.commandId).toBe(
      'edit.findPrevious',
    );

    // Editor-scoped shortcuts belong to CodeMirror's keymap in Phase 2.
    expect(findShortcut(keyEvent('z', { ctrlKey: true }), bindings)).toBeNull();
    expect(findShortcut(keyEvent('a', { ctrlKey: true }), bindings)).toBeNull();
    expect(findShortcut(keyEvent('Delete'), bindings)).toBeNull();
  });

  it('has no duplicate application shortcut', () => {
    const bindings = createShortcutBindings(Object.values(COMMANDS));
    const labels = bindings.map(
      (binding) => `${formatAriaShortcut(binding.shortcut)}→${binding.commandId}`,
    );
    const combos = bindings.map((binding) => formatAriaShortcut(binding.shortcut));

    expect(new Set(combos).size).toBe(combos.length);
    expect(labels.length).toBeGreaterThan(20);
  });
});

describe('command catalog and menus', () => {
  it('maps every definition to its own id', () => {
    for (const [id, definition] of Object.entries(COMMANDS)) {
      expect(definition.id).toBe(id);
      expect(definition.label.length).toBeGreaterThan(0);
    }
  });

  it('only references existing commands from menus', () => {
    const referenced = MENUS.flatMap((menu) =>
      menu.entries.filter((entry) => entry.type === 'command').map((entry) => entry.commandId),
    );

    for (const commandId of referenced) {
      expect(COMMANDS[commandId]).toBeDefined();
    }

    expect(new Set(referenced).size).toBe(referenced.length);
  });
});
