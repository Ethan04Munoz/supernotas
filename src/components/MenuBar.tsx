import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { CommandId, ResolvedCommand } from '../app/commands';
import { MENUS, type MenuId } from '../app/menus';
import { formatAriaShortcut, formatShortcut } from '../app/shortcuts';
import { fileTitleFromPath } from '../files/paths';
import { PREVIEW_DISABLED_REASON } from '../markdown/paths';
import { CheckIcon, PreviewIcon, SettingsIcon } from './icons';

interface MenuBarProps {
  commands: Readonly<Record<CommandId, ResolvedCommand>>;
  onCommand: (commandId: CommandId) => void;
  recentFiles: readonly string[];
  onOpenRecent: (path: string) => void;
  onClearRecent: () => void;
  previewAvailable: boolean;
  previewOpen: boolean;
  onTogglePreview: () => void;
}

type PendingFocus = 'first' | 'last';

function getAdjacentMenu(menuId: MenuId, offset: 1 | -1): MenuId {
  const currentIndex = MENUS.findIndex((menu) => menu.id === menuId);
  const nextIndex = (currentIndex + offset + MENUS.length) % MENUS.length;
  return MENUS[nextIndex].id;
}

export function MenuBar({
  commands,
  onCommand,
  recentFiles,
  onOpenRecent,
  onClearRecent,
  previewAvailable,
  previewOpen,
  onTogglePreview,
}: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuId | null>(null);

  const menubarRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const rootButtonRefs = useRef(new Map<MenuId, HTMLButtonElement>());
  const pendingFocusRef = useRef<PendingFocus | null>(null);

  const getEnabledItems = useCallback((): HTMLButtonElement[] => {
    const popup = popupRef.current;
    if (!popup) return [];
    return Array.from(popup.querySelectorAll<HTMLButtonElement>('.menu-item:not(:disabled)'));
  }, []);

  useEffect(() => {
    if (!openMenu) return;

    const pendingFocus = pendingFocusRef.current;
    pendingFocusRef.current = null;

    const items = getEnabledItems();
    const target = pendingFocus === 'last' ? items[items.length - 1] : items[0];
    (target ?? rootButtonRefs.current.get(openMenu))?.focus();
  }, [openMenu, getEnabledItems]);

  useEffect(() => {
    if (!openMenu) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!menubarRef.current?.contains(event.target as Node)) {
        pendingFocusRef.current = null;
        setOpenMenu(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => document.removeEventListener('pointerdown', handlePointerDown, true);
  }, [openMenu]);

  const closeMenu = (restoreFocusTo: MenuId) => {
    pendingFocusRef.current = null;
    setOpenMenu(null);
    rootButtonRefs.current.get(restoreFocusTo)?.focus();
  };

  const openMenuFrom = (menuId: MenuId, focus: PendingFocus = 'first') => {
    pendingFocusRef.current = focus;
    setOpenMenu(menuId);
  };

  const focusRelativeItem = (where: PendingFocus | 'next' | 'previous') => {
    const items = getEnabledItems();
    if (items.length === 0) return;

    if (where === 'first') {
      items[0].focus();
      return;
    }
    if (where === 'last') {
      items[items.length - 1].focus();
      return;
    }

    const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
    const offset = where === 'next' ? 1 : -1;
    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + offset + items.length) % items.length;
    items[nextIndex].focus();
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const rootButton = target.closest<HTMLButtonElement>('[data-menu-root]');
    const rootMenuId = rootButton?.dataset.menuRoot as MenuId | undefined;
    const key = event.key;

    if (openMenu) {
      const currentMenu = rootMenuId ?? openMenu;

      if (key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(currentMenu);
        return;
      }

      if (key === 'Tab') {
        pendingFocusRef.current = null;
        setOpenMenu(null);
        rootButtonRefs.current.get(currentMenu)?.focus();
        return;
      }

      if (key === 'ArrowRight' || key === 'ArrowLeft') {
        event.preventDefault();
        openMenuFrom(getAdjacentMenu(currentMenu, key === 'ArrowRight' ? 1 : -1), 'first');
        return;
      }

      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
        event.preventDefault();

        if (rootMenuId) {
          if (key === 'ArrowDown' || key === 'Home') focusRelativeItem('first');
          else focusRelativeItem('last');
          return;
        }

        if (key === 'Home') focusRelativeItem('first');
        else if (key === 'End') focusRelativeItem('last');
        else focusRelativeItem(key === 'ArrowDown' ? 'next' : 'previous');
      }

      return;
    }

    if (!rootMenuId) return;

    if (key === 'ArrowDown') {
      event.preventDefault();
      openMenuFrom(rootMenuId, 'first');
      return;
    }

    if (key === 'ArrowUp') {
      event.preventDefault();
      openMenuFrom(rootMenuId, 'last');
      return;
    }

    if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      openMenuFrom(rootMenuId, 'first');
      return;
    }

    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      event.preventDefault();
      const nextMenu = getAdjacentMenu(rootMenuId, key === 'ArrowRight' ? 1 : -1);
      rootButtonRefs.current.get(nextMenu)?.focus();
    }
  };

  const handleRootClick = (menuId: MenuId) => {
    if (openMenu === menuId) {
      pendingFocusRef.current = null;
      setOpenMenu(null);
      return;
    }
    openMenuFrom(menuId, 'first');
  };

  const handleRootPointerEnter = (menuId: MenuId) => {
    if (openMenu !== null && openMenu !== menuId) {
      openMenuFrom(menuId, 'first');
    }
  };

  const handleItemClick = (menuId: MenuId, commandId: CommandId) => {
    closeMenu(menuId);
    onCommand(commandId);
  };

  const handleRecentClick = (menuId: MenuId, path: string) => {
    closeMenu(menuId);
    onOpenRecent(path);
  };

  const handleClearRecentClick = (menuId: MenuId) => {
    closeMenu(menuId);
    onClearRecent();
  };

  const handleSettingsClick = () => {
    pendingFocusRef.current = null;
    setOpenMenu(null);
    onCommand('app.settings');
  };

  return (
    <div className="menubar" ref={menubarRef}>
      <div
        aria-label="Menú principal"
        className="menubar-menus"
        onKeyDown={handleMenuKeyDown}
        role="menubar"
      >
        {MENUS.map((menu) => {
          const expanded = openMenu === menu.id;

          return (
            <div className="menu-root" key={menu.id}>
              <button
                aria-controls={expanded ? `menu-${menu.id}` : undefined}
                aria-expanded={expanded}
                aria-haspopup="menu"
                className="menu-root-button"
                data-menu-root={menu.id}
                id={`menubar-${menu.id}`}
                onClick={() => handleRootClick(menu.id)}
                onPointerEnter={() => handleRootPointerEnter(menu.id)}
                ref={(element) => {
                  if (element) rootButtonRefs.current.set(menu.id, element);
                  else rootButtonRefs.current.delete(menu.id);
                }}
                role="menuitem"
                type="button"
              >
                {menu.label}
              </button>

              {expanded ? (
                <div
                  aria-labelledby={`menubar-${menu.id}`}
                  className="menu-popup"
                  id={`menu-${menu.id}`}
                  ref={popupRef}
                  role="menu"
                >
                  {menu.entries.flatMap((entry, index) => {
                    if (entry.type === 'separator') {
                      return [
                        <div
                          className="menu-separator"
                          key={`separator-${index}`}
                          role="separator"
                        />,
                      ];
                    }

                    if (entry.type === 'recent-files') {
                      if (recentFiles.length === 0) return [];

                      return [
                        ...recentFiles.map((path) => (
                          <button
                            className="menu-item menu-item-recent"
                            data-recent-path={path}
                            key={`recent-${path}`}
                            onClick={() => handleRecentClick(menu.id, path)}
                            role="menuitem"
                            tabIndex={-1}
                            title={path}
                            type="button"
                          >
                            <span aria-hidden="true" className="menu-item-mark" />
                            <span className="menu-item-label">{fileTitleFromPath(path)}</span>
                          </button>
                        )),
                        <button
                          className="menu-item"
                          key="recent-clear"
                          onClick={() => handleClearRecentClick(menu.id)}
                          role="menuitem"
                          tabIndex={-1}
                          type="button"
                        >
                          <span aria-hidden="true" className="menu-item-mark" />
                          <span className="menu-item-label">Limpiar lista de recientes</span>
                        </button>,
                        <div
                          className="menu-separator"
                          key="separator-recent-end"
                          role="separator"
                        />,
                      ];
                    }

                    const command = commands[entry.commandId];
                    const primaryShortcut = command.shortcuts[0];
                    const checkable = Boolean(command.checkable);

                    return (
                      <button
                        aria-checked={checkable ? Boolean(command.checked) : undefined}
                        aria-keyshortcuts={
                          command.shortcuts.length > 0
                            ? command.shortcuts.map(formatAriaShortcut).join(' ')
                            : undefined
                        }
                        className="menu-item"
                        data-command-id={command.id}
                        disabled={!command.enabled}
                        key={command.id}
                        onClick={() => handleItemClick(menu.id, command.id)}
                        role={checkable ? 'menuitemradio' : 'menuitem'}
                        tabIndex={-1}
                        title={
                          command.enabled
                            ? undefined
                            : (command.disabledReason ?? `Disponible en la Fase ${command.phase}`)
                        }
                        type="button"
                      >
                        <span aria-hidden="true" className="menu-item-mark">
                          {checkable && command.checked ? <CheckIcon size={14} /> : null}
                        </span>
                        <span className="menu-item-label">{command.label}</span>
                        {primaryShortcut ? (
                          <span aria-hidden="true" className="menu-item-shortcut">
                            {formatShortcut(primaryShortcut)}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="menubar-actions">
        <button
          aria-label="Vista previa de Markdown"
          aria-pressed={previewOpen}
          className={`preview-button${previewOpen ? ' preview-button-active' : ''}`}
          disabled={!previewAvailable}
          onClick={onTogglePreview}
          title={
            previewAvailable
              ? previewOpen
                ? 'Ocultar vista previa (Ctrl+Shift+V)'
                : 'Mostrar vista previa (Ctrl+Shift+V)'
              : PREVIEW_DISABLED_REASON
          }
          type="button"
        >
          <PreviewIcon size={16} />
        </button>

        <button
          aria-label="Ajustes"
          className="settings-button"
          onClick={handleSettingsClick}
          title="Ajustes (Ctrl+,)"
          type="button"
        >
          <SettingsIcon size={16} />
        </button>
      </div>
    </div>
  );
}
