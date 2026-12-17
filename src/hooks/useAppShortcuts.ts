import { useEffect, useMemo } from 'react';
import type { CommandId, ResolvedCommand } from '../app/commands';
import { createShortcutBindings, findShortcut } from '../app/shortcuts';

/**
 * Captures application shortcuts before WebView2's own accelerators see them.
 * Editor-scoped shortcuts are intentionally left to the editor keymap.
 */
export function useAppShortcuts(
  commands: Readonly<Record<string, ResolvedCommand>>,
  onCommand: (commandId: CommandId) => void,
  suspended = false,
): void {
  const bindings = useMemo(() => createShortcutBindings(Object.values(commands)), [commands]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      const binding = findShortcut(event, bindings);
      if (!binding) return;

      // Reserved shortcuts are always swallowed, even while a modal is open or
      // the command is not implemented yet, so WebView2 cannot react to them.
      event.preventDefault();
      event.stopPropagation();

      if (!suspended) {
        onCommand(binding.commandId as CommandId);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [bindings, onCommand, suspended]);
}
