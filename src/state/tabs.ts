export interface Tab {
  id: string;
  title: string;
  dirty: boolean;
}

export interface TabsState {
  tabs: Tab[];
  activeTabId: string;
  nextTabNumber: number;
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
  | { type: 'set-tab-dirty'; tabId: string; dirty: boolean };

export function untitledTitle(number: number): string {
  return number === 1 ? 'Sin título' : `Sin título ${number}`;
}

function createUntitledTab(number: number): Tab {
  return {
    id: `tab-${number}`,
    title: untitledTitle(number),
    dirty: false,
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
      if (!tab || tab.dirty === action.dirty) return state;

      return {
        ...state,
        tabs: state.tabs.map((candidate) =>
          candidate.id === action.tabId ? { ...candidate, dirty: action.dirty } : candidate,
        ),
      };
    }

    default:
      return state;
  }
}
