import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import type { Tab } from '../state/tabs';
import { CloseIcon, PlusIcon } from './icons';

interface TabStripProps {
  tabs: Tab[];
  activeTabId: string;
  onActivateTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onNewTab: () => void;
  onMoveTab: (tabId: string, insertionIndex: number) => void;
}

interface DragSession {
  tabId: string;
  pointerId: number;
  startX: number;
  active: boolean;
  insertionIndex: number;
}

interface DragVisual {
  tabId: string;
  insertionIndex: number;
}

const DRAG_THRESHOLD_PX = 5;

export function TabStrip({
  tabs,
  activeTabId,
  onActivateTab,
  onCloseTab,
  onNewTab,
  onMoveTab,
}: TabStripProps) {
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const tabItemRefs = useRef(new Map<string, HTMLDivElement>());
  const dragRef = useRef<DragSession | null>(null);
  const shouldFocusActiveRef = useRef(false);

  const tabsRef = useRef(tabs);
  const onMoveTabRef = useRef(onMoveTab);

  useEffect(() => {
    tabsRef.current = tabs;
  }, [tabs]);

  useEffect(() => {
    onMoveTabRef.current = onMoveTab;
  }, [onMoveTab]);

  const tabIdsKey = tabs.map((tab) => tab.id).join('|');

  useEffect(() => {
    const element = tabItemRefs.current.get(activeTabId);
    element?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [activeTabId, tabIdsKey]);

  useEffect(() => {
    if (!shouldFocusActiveRef.current) return;
    shouldFocusActiveRef.current = false;
    tabButtonRefs.current.get(activeTabId)?.focus();
  }, [activeTabId, tabIdsKey]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;

      if (!drag.active) {
        if (Math.abs(event.clientX - drag.startX) < DRAG_THRESHOLD_PX) return;
        drag.active = true;
      }

      event.preventDefault();

      const currentTabs = tabsRef.current;
      let insertionIndex = currentTabs.length;
      for (let index = 0; index < currentTabs.length; index += 1) {
        const element = tabItemRefs.current.get(currentTabs[index].id);
        const rect = element?.getBoundingClientRect();
        if (rect && rect.width > 0 && event.clientX < rect.left + rect.width / 2) {
          insertionIndex = index;
          break;
        }
      }

      drag.insertionIndex = insertionIndex;
      setDragVisual({ tabId: drag.tabId, insertionIndex });
    };

    const finishDrag = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;

      dragRef.current = null;
      if (drag.active) {
        onMoveTabRef.current(drag.tabId, drag.insertionIndex);
      }
      setDragVisual(null);
    };

    const cancelDrag = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;

      dragRef.current = null;
      setDragVisual(null);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', cancelDrag);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', cancelDrag);
    };
  }, []);

  const requestCloseTab = (tabId: string) => {
    if (tabListRef.current?.contains(document.activeElement)) {
      shouldFocusActiveRef.current = true;
    }
    onCloseTab(tabId);
  };

  const handleTabPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, tabId: string) => {
    if (event.button !== 0) return;

    onActivateTab(tabId);
    dragRef.current = {
      tabId,
      pointerId: event.pointerId,
      startX: event.clientX,
      active: false,
      insertionIndex: 0,
    };
  };

  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;

    if (nextIndex === null) return;

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    onActivateTab(nextTab.id);
    tabButtonRefs.current.get(nextTab.id)?.focus();
  };

  const handleAuxClick = (event: ReactMouseEvent<HTMLDivElement>, tabId: string) => {
    if (event.button !== 1) return;
    event.preventDefault();
    requestCloseTab(tabId);
  };

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    const scroller = event.currentTarget;
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      scroller.scrollLeft += event.deltaY;
    }
  };

  return (
    <div className="titlebar-tabs-area">
      <div className="tab-scroll" data-testid="tab-scroll" onWheel={handleWheel} ref={scrollRef}>
        <div
          aria-label="Pestañas abiertas"
          aria-orientation="horizontal"
          className="tab-list"
          ref={tabListRef}
          role="tablist"
        >
          {tabs.map((tab, index) => {
            const active = tab.id === activeTabId;
            const dragging = dragVisual?.tabId === tab.id;
            const dropBefore = dragVisual !== null && dragVisual.insertionIndex === index;
            const dropAfter =
              dragVisual !== null &&
              index === tabs.length - 1 &&
              dragVisual.insertionIndex === tabs.length;

            const itemClassName = [
              'tab-item',
              active ? 'tab-item-active' : '',
              dragging ? 'tab-item-dragging' : '',
              dropBefore ? 'tab-item-drop-before' : '',
              dropAfter ? 'tab-item-drop-after' : '',
            ]
              .filter(Boolean)
              .join(' ');

            const closeLabel = tab.dirty
              ? `Cerrar ${tab.title} (cambios sin guardar)`
              : `Cerrar ${tab.title}`;

            const title = tab.conflict
              ? `${tab.path ?? tab.title} (el archivo cambió fuera)`
              : tab.fileMissing
                ? `${tab.path ?? tab.title} (archivo no encontrado)`
                : (tab.path ?? tab.title);

            return (
              <div
                className={itemClassName}
                data-conflict={tab.conflict ? 'true' : undefined}
                data-file-missing={tab.fileMissing ? 'true' : undefined}
                data-tab-id={tab.id}
                key={tab.id}
                onAuxClick={(event) => handleAuxClick(event, tab.id)}
                ref={(element) => {
                  if (element) tabItemRefs.current.set(tab.id, element);
                  else tabItemRefs.current.delete(tab.id);
                }}
                role="presentation"
              >
                <button
                  aria-controls={active ? 'editor-panel' : undefined}
                  aria-selected={active}
                  className="tab-button"
                  id={`tab-${tab.id}`}
                  onClick={() => onActivateTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  onPointerDown={(event) => handleTabPointerDown(event, tab.id)}
                  ref={(element) => {
                    if (element) tabButtonRefs.current.set(tab.id, element);
                    else tabButtonRefs.current.delete(tab.id);
                  }}
                  role="tab"
                  tabIndex={active ? 0 : -1}
                  title={title}
                  type="button"
                >
                  <span className="tab-title">{tab.title}</span>
                </button>

                <button
                  aria-label={closeLabel}
                  className={`tab-close${tab.dirty ? ' tab-close-dirty' : ''}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    requestCloseTab(tab.id);
                  }}
                  onPointerDown={(event) => event.stopPropagation()}
                  tabIndex={active ? 0 : -1}
                  title={tab.dirty ? 'Cerrar pestaña (cambios sin guardar)' : 'Cerrar pestaña'}
                  type="button"
                >
                  {tab.dirty ? (
                    <span
                      aria-hidden="true"
                      className="tab-dirty-dot"
                      data-testid="tab-dirty-dot"
                    />
                  ) : null}
                  <span aria-hidden="true" className="tab-close-x">
                    <CloseIcon size={12} />
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <button
        aria-label="Nueva pestaña"
        className="tab-new-button"
        onClick={onNewTab}
        title="Nueva pestaña (Ctrl+N)"
        type="button"
      >
        <PlusIcon size={14} />
      </button>

      <div aria-hidden="true" className="titlebar-drag-region" data-tauri-drag-region />
    </div>
  );
}
