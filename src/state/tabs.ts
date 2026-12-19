import {
  DEFAULT_ENCODING,
  DEFAULT_LINE_ENDING,
  type LineEnding,
  type TextEncoding,
} from '../files/encodings';
import type { FileFingerprint } from '../files/fingerprint';
import { isMarkdownPath } from '../markdown/paths';

export interface TabCursor {
  anchor: number;
  head: number;
}

export interface TabScroll {
  top: number;
  left: number;
}

export interface Tab {
  id: string;
  title: string;
  dirty: boolean;
  path: string | null;
  encoding: TextEncoding;
  lineEnding: LineEnding;
  savedEncoding: TextEncoding;
  savedLineEnding: LineEnding;
  contentDirty: boolean;
  /** LF-normalized text loaded from disk, consumed by the editor on loadRevision changes. */
  documentText: string;
  loadRevision: number;
  /** Known saved version of the document; null for untitled documents without a baseline. */
  baselineText: string | null;
  savedFingerprint: FileFingerprint | null;
  conflict: boolean;
  fileMissing: boolean;
  cursor: TabCursor;
  scroll: TabScroll;
  previewOpen: boolean;
}

export interface TabsState {
  tabs: Tab[];
  activeTabId: string;
  nextTabNumber: number;
}

export interface OpenDocumentPayload {
  path: string;
  title: string;
  encoding: TextEncoding;
  lineEnding: LineEnding;
  text: string;
  fingerprint?: FileFingerprint | null;
}

export type TabsAction =
  | { type: 'new-tab' }
  | { type: 'close-tab'; tabId: string }
  | { type: 'close-active-tab' }
  | { type: 'activate-tab'; tabId: string }
  | { type: 'next-tab' }
  | { type: 'previous-tab' }
  | { type: 'select-tab'; index: number }
  | { type: 'select-last-tab' }
  | { type: 'move-tab'; tabId: string; insertionIndex: number }
  | { type: 'set-tab-dirty'; tabId: string; dirty: boolean }
  | { type: 'open-document'; tabId?: string | null; document: OpenDocumentPayload }
  | { type: 'set-tab-encoding'; tabId: string; encoding: TextEncoding }
  | { type: 'set-tab-line-ending'; tabId: string; lineEnding: LineEnding }
  | { type: 'set-tab-preview-open'; tabId: string; open: boolean }
  | {
      type: 'mark-tab-saved';
      tabId: string;
      path: string;
      title: string;
      encoding: TextEncoding;
      lineEnding: LineEnding;
      contentDirty: boolean;
      savedFingerprint?: FileFingerprint | null;
    }
  | {
      type: 'restore-session';
      tabs: Tab[];
      activeTabId: string;
      nextTabNumber: number;
    };

export function untitledTitle(number: number): string {
  return number === 1 ? 'Sin título' : `Sin título ${number}`;
}

export function computeTabDirty(
  tab: Pick<Tab, 'contentDirty' | 'encoding' | 'lineEnding' | 'savedEncoding' | 'savedLineEnding'>,
): boolean {
  return (
    tab.contentDirty || tab.encoding !== tab.savedEncoding || tab.lineEnding !== tab.savedLineEnding
  );
}

function normalizeTab(tab: Tab): Tab {
  const dirty = computeTabDirty(tab);
  return tab.dirty === dirty ? tab : { ...tab, dirty };
}

export function createUntitledTab(number: number): Tab {
  return {
    id: `tab-${number}`,
    title: untitledTitle(number),
    dirty: false,
    path: null,
    encoding: DEFAULT_ENCODING,
    lineEnding: DEFAULT_LINE_ENDING,
    savedEncoding: DEFAULT_ENCODING,
    savedLineEnding: DEFAULT_LINE_ENDING,
    contentDirty: false,
    documentText: '',
    loadRevision: 0,
    baselineText: null,
    savedFingerprint: null,
    conflict: false,
    fileMissing: false,
    cursor: { anchor: 0, head: 0 },
    scroll: { top: 0, left: 0 },
    previewOpen: false,
  };
}

export function createInitialTabsState(): TabsState {
  const firstTab = createUntitledTab(1);
  return {
    tabs: [firstTab],
    activeTabId: firstTab.id,
    nextTabNumber: 2,
  };
}

export function getActiveTab(state: TabsState): Tab {
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? state.tabs[0];
}

function addTab(state: TabsState): TabsState {
  const tab = createUntitledTab(state.nextTabNumber);
  return {
    tabs: [...state.tabs, tab],
    activeTabId: tab.id,
    nextTabNumber: state.nextTabNumber + 1,
  };
}

function closeTab(state: TabsState, tabId: string): TabsState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId);
  if (index === -1) return state;

  const remaining = state.tabs.filter((tab) => tab.id !== tabId);

  // Phase 1 keeps the shell alive with a fresh tab. Phase 4 replaces this with
  // the window-close and session-restore flow.
  if (remaining.length === 0) {
    const replacement = createUntitledTab(state.nextTabNumber);
    return {
      tabs: [replacement],
      activeTabId: replacement.id,
      nextTabNumber: state.nextTabNumber + 1,
    };
  }

  let activeTabId = state.activeTabId;
  if (state.activeTabId === tabId) {
    activeTabId = remaining[Math.min(index, remaining.length - 1)].id;
  }

  return { ...state, tabs: remaining, activeTabId };
}

function cycleTab(state: TabsState, offset: 1 | -1): TabsState {
  const count = state.tabs.length;
  if (count <= 1) return state;

  const currentIndex = state.tabs.findIndex((tab) => tab.id === state.activeTabId);
  if (currentIndex === -1) return state;

  const nextIndex = (currentIndex + offset + count) % count;
  const nextTab = state.tabs[nextIndex];
  return nextTab.id === state.activeTabId ? state : { ...state, activeTabId: nextTab.id };
}

function selectTab(state: TabsState, index: number): TabsState {
  if (!Number.isInteger(index) || index < 0 || index >= state.tabs.length) return state;

  const target = state.tabs[index];
  return target.id === state.activeTabId ? state : { ...state, activeTabId: target.id };
}

function moveTab(tabs: Tab[], tabId: string, insertionIndex: number): Tab[] {
  const fromIndex = tabs.findIndex((tab) => tab.id === tabId);
  if (fromIndex === -1 || !Number.isFinite(insertionIndex)) return tabs;

  const boundedInsertion = Math.max(0, Math.min(Math.trunc(insertionIndex), tabs.length));
  let targetIndex = boundedInsertion;
  if (fromIndex < boundedInsertion) targetIndex -= 1;

  const reordered = tabs.filter((tab) => tab.id !== tabId);
  targetIndex = Math.max(0, Math.min(targetIndex, reordered.length));

  if (targetIndex === fromIndex) return tabs;

  reordered.splice(targetIndex, 0, tabs[fromIndex]);
  return reordered;
}

function loadedTab(tab: Tab, document: OpenDocumentPayload): Tab {
  return {
    ...tab,
    title: document.title,
    path: document.path,
    encoding: document.encoding,
    lineEnding: document.lineEnding,
    savedEncoding: document.encoding,
    savedLineEnding: document.lineEnding,
    contentDirty: false,
    dirty: false,
    documentText: document.text,
    loadRevision: tab.loadRevision + 1,
    baselineText: document.text,
    savedFingerprint: document.fingerprint ?? null,
    conflict: false,
    fileMissing: false,
    cursor: { anchor: 0, head: 0 },
    scroll: { top: 0, left: 0 },
    previewOpen: false,
  };
}

function openDocument(
  state: TabsState,
  tabId: string | null | undefined,
  document: OpenDocumentPayload,
): TabsState {
  if (tabId) {
    const existing = state.tabs.find((tab) => tab.id === tabId);
    if (existing) {
      const updated = loadedTab(existing, document);
      return {
        ...state,
        tabs: state.tabs.map((tab) => (tab.id === tabId ? updated : tab)),
        activeTabId: updated.id,
      };
    }
  }

  const number = state.nextTabNumber;
  const created: Tab = {
    ...loadedTab(createUntitledTab(number), document),
    loadRevision: 1,
  };
  return {
    tabs: [...state.tabs, created],
    activeTabId: created.id,
    nextTabNumber: number + 1,
  };
}

export function tabsReducer(state: TabsState, action: TabsAction): TabsState {
  switch (action.type) {
    case 'new-tab':
      return addTab(state);

    case 'close-tab':
      return closeTab(state, action.tabId);

    case 'close-active-tab':
      return closeTab(state, state.activeTabId);

    case 'activate-tab': {
      if (state.activeTabId === action.tabId) return state;
      if (!state.tabs.some((tab) => tab.id === action.tabId)) return state;
      return { ...state, activeTabId: action.tabId };
    }

    case 'next-tab':
      return cycleTab(state, 1);

    case 'previous-tab':
      return cycleTab(state, -1);

    case 'select-tab':
      return selectTab(state, action.index);

    case 'select-last-tab':
      return selectTab(state, state.tabs.length - 1);

    case 'move-tab': {
      const tabs = moveTab(state.tabs, action.tabId, action.insertionIndex);
      return tabs === state.tabs ? state : { ...state, tabs };
    }

    case 'set-tab-dirty': {
      const tab = state.tabs.find((candidate) => candidate.id === action.tabId);
      if (!tab || tab.contentDirty === action.dirty) return state;

      const updated = normalizeTab({ ...tab, contentDirty: action.dirty });
      return {
        ...state,
        tabs: state.tabs.map((candidate) => (candidate.id === action.tabId ? updated : candidate)),
      };
    }

    case 'open-document': {
      const next = openDocument(state, action.tabId, action.document);
      return next;
    }

    case 'set-tab-encoding': {
      const tab = state.tabs.find((candidate) => candidate.id === action.tabId);
      if (!tab || tab.encoding === action.encoding) return state;

      const updated = normalizeTab({ ...tab, encoding: action.encoding });
      return {
        ...state,
        tabs: state.tabs.map((candidate) => (candidate.id === action.tabId ? updated : candidate)),
      };
    }

    case 'set-tab-line-ending': {
      const tab = state.tabs.find((candidate) => candidate.id === action.tabId);
      if (!tab || tab.lineEnding === action.lineEnding) return state;

      const updated = normalizeTab({ ...tab, lineEnding: action.lineEnding });
      return {
        ...state,
        tabs: state.tabs.map((candidate) => (candidate.id === action.tabId ? updated : candidate)),
      };
    }

    case 'set-tab-preview-open': {
      const tab = state.tabs.find((candidate) => candidate.id === action.tabId);
      if (!tab || tab.previewOpen === action.open) return state;
      return {
        ...state,
        tabs: state.tabs.map((candidate) =>
          candidate.id === action.tabId ? { ...candidate, previewOpen: action.open } : candidate,
        ),
      };
    }

    case 'mark-tab-saved': {
      const tab = state.tabs.find((candidate) => candidate.id === action.tabId);
      if (!tab) return state;

      const updated: Tab = {
        ...tab,
        path: action.path,
        title: action.title,
        encoding: action.encoding,
        lineEnding: action.lineEnding,
        savedEncoding: action.encoding,
        savedLineEnding: action.lineEnding,
        contentDirty: action.contentDirty,
        dirty: false,
        savedFingerprint: action.savedFingerprint ?? tab.savedFingerprint ?? null,
        conflict: false,
        fileMissing: false,
        previewOpen: isMarkdownPath(action.path) ? tab.previewOpen : false,
      };
      const normalized = normalizeTab(updated);
      return {
        ...state,
        tabs: state.tabs.map((candidate) =>
          candidate.id === action.tabId ? normalized : candidate,
        ),
      };
    }

    case 'restore-session': {
      if (action.tabs.length === 0) return state;
      const activeTabId = action.tabs.some((tab) => tab.id === action.activeTabId)
        ? action.activeTabId
        : action.tabs[0].id;
      return {
        tabs: action.tabs.map(normalizeTab),
        activeTabId,
        nextTabNumber: Math.max(2, Math.trunc(action.nextTabNumber)),
      };
    }

    default:
      return state;
  }
}
