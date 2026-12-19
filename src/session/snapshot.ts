import { clampZoom, DEFAULT_ZOOM } from '../editor/fonts';
import type { Tab, TabCursor, TabScroll } from '../state/tabs';
import { SCHEMA_VERSION, type SessionFile, type SessionTab } from './types';

export interface TabViewSnapshot {
  text: string;
  cursor: TabCursor;
  scroll: TabScroll;
}

export interface BuildSessionOptions {
  tabs: Tab[];
  activeTabId: string;
  nextTabNumber: number;
  tabZoom: Record<string, number>;
  getView: (tabId: string) => TabViewSnapshot | null;
  empty?: boolean;
}

export function buildSessionFile({
  tabs,
  activeTabId,
  nextTabNumber,
  tabZoom,
  getView,
  empty = false,
}: BuildSessionOptions): SessionFile {
  const nextNumber = Math.max(2, Math.trunc(nextTabNumber));
  if (empty) {
    return {
      schemaVersion: SCHEMA_VERSION,
      tabs: [],
      activeTabId: null,
      nextTabNumber: nextNumber,
    };
  }

  const sessionTabs: SessionTab[] = tabs.map((tab) => {
    const view = getView(tab.id);
    return {
      id: tab.id,
      title: tab.title,
      path: tab.path,
      encoding: tab.encoding,
      lineEnding: tab.lineEnding,
      savedEncoding: tab.savedEncoding,
      savedLineEnding: tab.savedLineEnding,
      dirty: tab.dirty,
      contentDirty: tab.contentDirty,
      cursor: view?.cursor ?? tab.cursor,
      scroll: view?.scroll ?? tab.scroll,
      zoom: clampZoom(tabZoom[tab.id] ?? DEFAULT_ZOOM),
      savedFingerprint: tab.savedFingerprint,
      previewOpen: Boolean(tab.previewOpen),
    };
  });

  return {
    schemaVersion: SCHEMA_VERSION,
    tabs: sessionTabs,
    activeTabId: activeTabId || null,
    nextTabNumber: nextNumber,
  };
}
