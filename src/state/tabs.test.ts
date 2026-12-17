import { describe, expect, it } from 'vitest';
import {
  createInitialTabsState,
  getActiveTab,
  tabsReducer,
  untitledTitle,
  type TabsState,
} from './tabs';

function titles(state: TabsState): string[] {
  return state.tabs.map((tab) => tab.title);
}

function withTabs(count: number): TabsState {
  let state = createInitialTabsState();
  for (let index = 1; index < count; index += 1) {
    state = tabsReducer(state, { type: 'new-tab' });
  }
  return state;
}

describe('tabs reducer', () => {
  it('starts with a single untitled tab', () => {
    const state = createInitialTabsState();

    expect(state.tabs).toEqual([{ id: 'tab-1', title: 'Sin título', dirty: false }]);
    expect(state.activeTabId).toBe('tab-1');
    expect(state.nextTabNumber).toBe(2);
    expect(getActiveTab(state).title).toBe('Sin título');
    expect(untitledTitle(1)).toBe('Sin título');
    expect(untitledTitle(4)).toBe('Sin título 4');
  });

  it('adds numbered tabs and activates the newest one', () => {
    const state = tabsReducer(createInitialTabsState(), { type: 'new-tab' });

    expect(titles(state)).toEqual(['Sin título', 'Sin título 2']);
    expect(state.activeTabId).toBe('tab-2');
    expect(state.nextTabNumber).toBe(3);
  });

  it('activates existing tabs and ignores unknown ids', () => {
    const state = withTabs(2);
    const activated = tabsReducer(state, { type: 'activate-tab', tabId: 'tab-1' });

    expect(activated.activeTabId).toBe('tab-1');
    expect(tabsReducer(activated, { type: 'activate-tab', tabId: 'tab-1' })).toBe(activated);
    expect(tabsReducer(activated, { type: 'activate-tab', tabId: 'missing' })).toBe(activated);
  });

  it('selects the right neighbor, then the left one, when closing the active tab', () => {
    const threeTabs = withTabs(3);
    const middleActive = tabsReducer(threeTabs, { type: 'activate-tab', tabId: 'tab-2' });
    const closedMiddle = tabsReducer(middleActive, { type: 'close-active-tab' });

    expect(titles(closedMiddle)).toEqual(['Sin título', 'Sin título 3']);
    expect(closedMiddle.activeTabId).toBe('tab-3');

    const lastActive = tabsReducer(closedMiddle, { type: 'activate-tab', tabId: 'tab-3' });
    const closedLast = tabsReducer(lastActive, { type: 'close-active-tab' });

    expect(titles(closedLast)).toEqual(['Sin título']);
    expect(closedLast.activeTabId).toBe('tab-1');
  });

  it('keeps the active tab when closing an inactive one', () => {
    const state = tabsReducer(withTabs(3), { type: 'activate-tab', tabId: 'tab-1' });
    const closed = tabsReducer(state, { type: 'close-tab', tabId: 'tab-2' });

    expect(titles(closed)).toEqual(['Sin título', 'Sin título 3']);
    expect(closed.activeTabId).toBe('tab-1');
    expect(tabsReducer(closed, { type: 'close-tab', tabId: 'tab-2' })).toBe(closed);
    expect(tabsReducer(closed, { type: 'close-tab', tabId: 'missing' })).toBe(closed);
  });

  it('creates a fresh untitled tab when the last one is closed', () => {
    const state = tabsReducer(createInitialTabsState(), { type: 'close-active-tab' });

    expect(state.tabs).toEqual([{ id: 'tab-2', title: 'Sin título 2', dirty: false }]);
    expect(state.activeTabId).toBe('tab-2');
    expect(state.nextTabNumber).toBe(3);
  });

  it('cycles forward and backward with wrap-around', () => {
    const state = tabsReducer(withTabs(3), { type: 'activate-tab', tabId: 'tab-1' });

    expect(tabsReducer(state, { type: 'previous-tab' }).activeTabId).toBe('tab-3');

    const second = tabsReducer(state, { type: 'next-tab' });
    expect(second.activeTabId).toBe('tab-2');

    const third = tabsReducer(second, { type: 'next-tab' });
    expect(third.activeTabId).toBe('tab-3');

    const wrapped = tabsReducer(third, { type: 'next-tab' });
    expect(wrapped.activeTabId).toBe('tab-1');

    expect(tabsReducer(wrapped, { type: 'previous-tab' }).activeTabId).toBe('tab-3');

    const single = createInitialTabsState();
    expect(tabsReducer(single, { type: 'next-tab' })).toBe(single);
    expect(tabsReducer(single, { type: 'previous-tab' })).toBe(single);
  });

  it('selects by index and last tab while rejecting invalid indices', () => {
    const state = tabsReducer(withTabs(3), { type: 'activate-tab', tabId: 'tab-1' });

    expect(tabsReducer(state, { type: 'select-tab', index: 2 }).activeTabId).toBe('tab-3');
    expect(tabsReducer(state, { type: 'select-tab', index: 0 })).toBe(state);
    expect(tabsReducer(state, { type: 'select-tab', index: -1 })).toBe(state);
    expect(tabsReducer(state, { type: 'select-tab', index: 3 })).toBe(state);
    expect(tabsReducer(state, { type: 'select-tab', index: 1.5 })).toBe(state);
    expect(tabsReducer(state, { type: 'select-tab', index: Number.NaN })).toBe(state);
    expect(tabsReducer(state, { type: 'select-last-tab' }).activeTabId).toBe('tab-3');
  });

  it('reorders tabs by insertion slot without changing the active tab', () => {
    const state = tabsReducer(withTabs(3), { type: 'activate-tab', tabId: 'tab-2' });

    const firstToEnd = tabsReducer(state, { type: 'move-tab', tabId: 'tab-1', insertionIndex: 3 });
    expect(titles(firstToEnd)).toEqual(['Sin título 2', 'Sin título 3', 'Sin título']);
    expect(firstToEnd.activeTabId).toBe('tab-2');

    const lastToStart = tabsReducer(state, {
      type: 'move-tab',
      tabId: 'tab-3',
      insertionIndex: 0,
    });
    expect(titles(lastToStart)).toEqual(['Sin título 3', 'Sin título', 'Sin título 2']);

    const middleToStart = tabsReducer(state, {
      type: 'move-tab',
      tabId: 'tab-2',
      insertionIndex: 0,
    });
    expect(titles(middleToStart)).toEqual(['Sin título 2', 'Sin título', 'Sin título 3']);
    expect(middleToStart.activeTabId).toBe('tab-2');

    // Inserting before or after the dragged tab itself is a no-op.
    expect(tabsReducer(state, { type: 'move-tab', tabId: 'tab-2', insertionIndex: 1 })).toBe(state);
    expect(tabsReducer(state, { type: 'move-tab', tabId: 'tab-2', insertionIndex: 2 })).toBe(state);
    expect(tabsReducer(state, { type: 'move-tab', tabId: 'missing', insertionIndex: 0 })).toBe(
      state,
    );
    expect(
      tabsReducer(state, { type: 'move-tab', tabId: 'tab-1', insertionIndex: Number.NaN }),
    ).toBe(state);

    expect(
      titles(tabsReducer(state, { type: 'move-tab', tabId: 'tab-1', insertionIndex: 99 })),
    ).toEqual(['Sin título 2', 'Sin título 3', 'Sin título']);
    expect(
      titles(tabsReducer(state, { type: 'move-tab', tabId: 'tab-2', insertionIndex: -10 })),
    ).toEqual(['Sin título 2', 'Sin título', 'Sin título 3']);
  });

  it('tracks the modified flag per tab', () => {
    const state = withTabs(2);
    const marked = tabsReducer(state, { type: 'set-tab-dirty', tabId: 'tab-1', dirty: true });

    expect(marked.tabs[0].dirty).toBe(true);
    expect(marked.tabs[1].dirty).toBe(false);
    expect(marked.activeTabId).toBe(state.activeTabId);
    expect(tabsReducer(marked, { type: 'set-tab-dirty', tabId: 'tab-1', dirty: true })).toBe(
      marked,
    );
    expect(tabsReducer(marked, { type: 'set-tab-dirty', tabId: 'missing', dirty: true })).toBe(
      marked,
    );

    const cleared = tabsReducer(marked, { type: 'set-tab-dirty', tabId: 'tab-1', dirty: false });
    expect(cleared.tabs[0].dirty).toBe(false);
  });
});
