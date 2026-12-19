import { isolateHistory, redo, undo } from '@codemirror/commands';
import { EditorSelection, EditorState, Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { EditorContextMenu, type EditorMenuCommand } from '../components/EditorContextMenu';
import { FindPanel, type FindPanelMode } from '../components/FindPanel';
import {
  copySelection,
  cutSelection,
  deleteSelectionOrCharacter,
  pasteInto,
  selectAllText,
} from './clipboard';
import {
  configEffects,
  createEditorExtensions,
  type EditorCallbacks,
  type EditorConfig,
} from './extensions';
import { setSearchHighlight } from './highlight';
import {
  findMatches,
  findNextMatchIndex,
  findPreviousMatchIndex,
  type SearchOptions,
} from './search';
import { computeEditorStatus, type EditorStatus } from './status';
import type { Tab } from '../state/tabs';

export interface EditorSettings {
  wordWrap: boolean;
  lineNumbers: boolean;
  statusBar: boolean;
  fontFamily: string;
  fontSize: number;
}

export interface EditorPaneHandle {
  focus(): void;
  exec(command: EditorMenuCommand): void;
  openFind(mode: FindPanelMode): void;
  findNext(): void;
  findPrevious(): void;
  closeFind(): void;
  getText(): string;
  getTabText(tabId: string): string;
  getTabViewSnapshot(tabId: string): {
    text: string;
    cursor: { anchor: number; head: number };
    scroll: { top: number; left: number };
  };
  markSaved(tabId: string, savedText: string): boolean;
}

function textFromString(text: string): Text {
  return Text.of(text.split('\n'));
}

interface EditorPaneProps {
  tabs: Tab[];
  activeTabId: string;
  settings: EditorSettings;
  zoom: number;
  dark: boolean;
  onDirtyChange: (tabId: string, dirty: boolean) => void;
  onStatusChange: (status: EditorStatus) => void;
  onDocumentChange?: (tabId: string, doc: Text) => void;
  onActiveDocumentChange?: (tabId: string, doc: Text) => void;
  previewActive?: boolean;
  onSessionActivity?: () => void;
}

interface FindState {
  mode: FindPanelMode;
  query: string;
  replacement: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  wrap: boolean;
  count: number;
  activeIndex: number;
  message: string | null;
}

interface SearchDefaults {
  query: string;
  replacement: string;
  caseSensitive: boolean;
  wholeWord: boolean;
  wrap: boolean;
}

type SearchDirection = 'first' | 'next' | 'previous' | 'refresh';

interface SearchOverrides {
  query?: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  wrap?: boolean;
}

interface ContextMenuState {
  x: number;
  y: number;
  hasSelection: boolean;
}

export const EditorPane = forwardRef<EditorPaneHandle, EditorPaneProps>(function EditorPane(
  {
    tabs,
    activeTabId,
    settings,
    zoom,
    dark,
    onDirtyChange,
    onStatusChange,
    onDocumentChange,
    onActiveDocumentChange,
    previewActive = false,
    onSessionActivity,
  },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const statesRef = useRef(new Map<string, EditorState>());
  const scrollRef = useRef(new Map<string, { top: number; left: number }>());
  const dirtyRef = useRef(new Map<string, boolean>());
  const baselineRef = useRef(new Map<string, Text | null>());
  const loadedRevisionsRef = useRef(new Map<string, number>());
  const activeTabIdRef = useRef(activeTabId);
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;

  const searchInputRef = useRef<HTMLInputElement>(null);
  const focusSearchInputRef = useRef(false);
  const searchRefreshRef = useRef(false);
  const skipSearchRefreshRef = useRef(false);
  const activeIndexRef = useRef(-1);

  const [findState, setFindState] = useState<FindState | null>(null);
  const findRef = useRef<FindState | null>(null);
  findRef.current = findState;

  const lastSearchRef = useRef<SearchDefaults>({
    query: '',
    replacement: '',
    caseSensitive: false,
    wholeWord: false,
    wrap: true,
  });

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const config: EditorConfig = {
    wordWrap: settings.wordWrap,
    lineNumbers: settings.lineNumbers,
    fontFamily: settings.fontFamily,
    fontSize: (settings.fontSize * zoom) / 100,
    dark,
  };
  const configRef = useRef(config);
  configRef.current = config;

  const callbacksRef = useRef<EditorCallbacks>({
    onChange: () => undefined,
    onStatus: () => undefined,
    onContextMenu: () => undefined,
  });

  function createStateForTab(tab: Tab | undefined, fallbackText = '') {
    const text = tab?.documentText ?? fallbackText;
    const doc = textFromString(text);
    const rawAnchor = tab?.cursor?.anchor ?? 0;
    const rawHead = tab?.cursor?.head ?? rawAnchor;
    const anchor = Math.min(Math.max(rawAnchor, 0), doc.length);
    const head = Math.min(Math.max(rawHead, 0), doc.length);
    const state = EditorState.create({
      doc,
      selection: EditorSelection.single(anchor, head),
      extensions: createEditorExtensions(configRef.current, callbacksRef),
    });
    const baseline = tab && tab.baselineText !== null ? textFromString(tab.baselineText) : null;
    return { state, baseline };
  }

  function commitFind(next: FindState | null): void {
    findRef.current = next;
    setFindState(next);
  }

  function updateFind(patch: Partial<FindState>): void {
    const current = findRef.current;
    if (!current) return;
    const next = { ...current, ...patch };
    findRef.current = next;
    setFindState(next);
  }

  function updateSearchDefaults(patch: Partial<SearchDefaults>): void {
    lastSearchRef.current = { ...lastSearchRef.current, ...patch };
  }

  function searchParams(overrides?: SearchOverrides): {
    query: string;
    options: SearchOptions;
    wrap: boolean;
  } {
    const base = findRef.current ?? lastSearchRef.current;
    return {
      query: overrides?.query ?? base.query,
      options: {
        caseSensitive: overrides?.caseSensitive ?? base.caseSensitive,
        wholeWord: overrides?.wholeWord ?? base.wholeWord,
      },
      wrap: overrides?.wrap ?? base.wrap,
    };
  }

  function runSearch(direction: SearchDirection, overrides?: SearchOverrides): void {
    const view = viewRef.current;
    if (!view) return;

    const { query, options, wrap } = searchParams(overrides);
    if (!query) {
      activeIndexRef.current = -1;
      view.dispatch({ effects: setSearchHighlight.of(null) });
      updateFind({ count: 0, activeIndex: -1, message: null });
      return;
    }

    const matches = findMatches(view.state.doc.toString(), query, options);
    if (matches.length === 0) {
      activeIndexRef.current = -1;
      view.dispatch({ effects: setSearchHighlight.of({ query, options, activeIndex: -1 }) });
      updateFind({ count: 0, activeIndex: -1, message: null });
      return;
    }

    const selection = view.state.selection.main;
    let index: number;

    if (direction === 'first') {
      index = findNextMatchIndex(matches, selection.from, wrap);
    } else if (direction === 'next') {
      index = findNextMatchIndex(matches, selection.to, wrap);
    } else if (direction === 'previous') {
      index = findPreviousMatchIndex(matches, selection.from, wrap);
    } else {
      index = activeIndexRef.current;
      if (index < 0 || index >= matches.length) {
        index = findNextMatchIndex(matches, selection.from, wrap);
      }
    }

    if (index < 0) {
      const message =
        direction === 'previous'
          ? 'Inicio del documento'
          : direction === 'next'
            ? 'Fin del documento'
            : 'Sin resultados desde el cursor';
      const active = activeIndexRef.current;
      view.dispatch({
        effects: setSearchHighlight.of({ query, options, activeIndex: active }),
      });
      updateFind({ count: matches.length, activeIndex: active, message });
      return;
    }

    activeIndexRef.current = index;

    const match = matches[index];
    view.dispatch({
      selection: { anchor: match.from, head: match.to },
      effects: [
        setSearchHighlight.of({ query, options, activeIndex: index }),
        EditorView.scrollIntoView(match.from, { y: 'center' }),
      ],
    });
    updateFind({ count: matches.length, activeIndex: index, message: null });
  }

  function scheduleSearchRefresh(): void {
    const openFind = findRef.current;
    if (!openFind || !openFind.query || searchRefreshRef.current) return;

    searchRefreshRef.current = true;
    queueMicrotask(() => {
      searchRefreshRef.current = false;
      const view = viewRef.current;
      const current = findRef.current;
      if (!view || !current || !current.query) return;

      const options: SearchOptions = {
        caseSensitive: current.caseSensitive,
        wholeWord: current.wholeWord,
      };
      const matches = findMatches(view.state.doc.toString(), current.query, options);
      const index =
        matches.length === 0
          ? -1
          : Math.min(Math.max(activeIndexRef.current, 0), matches.length - 1);
      activeIndexRef.current = index;
      view.dispatch({
        effects: setSearchHighlight.of(
          index === -1 ? null : { query: current.query, options, activeIndex: index },
        ),
      });
      updateFind({ count: matches.length, activeIndex: index, message: null });
    });
  }

  function openFind(mode: FindPanelMode): void {
    const view = viewRef.current;
    const defaults = lastSearchRef.current;
    let query = defaults.query;

    const selection = view?.state.selection.main;
    if (view && selection && selection.from !== selection.to) {
      const selected = view.state.sliceDoc(selection.from, selection.to);
      if (selected.length > 0 && !selected.includes('\n')) {
        query = selected;
      }
    }

    const next: FindState = {
      mode,
      query,
      replacement: defaults.replacement,
      caseSensitive: defaults.caseSensitive,
      wholeWord: defaults.wholeWord,
      wrap: defaults.wrap,
      count: 0,
      activeIndex: -1,
      message: null,
    };

    lastSearchRef.current = { ...defaults, query };
    activeIndexRef.current = -1;
    focusSearchInputRef.current = true;
    commitFind(next);

    if (query) {
      runSearch('first', { query });
    } else {
      view?.dispatch({ effects: setSearchHighlight.of(null) });
    }
  }

  function closeFind(): void {
    commitFind(null);
    activeIndexRef.current = -1;
    viewRef.current?.dispatch({ effects: setSearchHighlight.of(null) });
    viewRef.current?.focus();
  }

  function findNext(): void {
    const panel = findRef.current;
    const params = panel ?? lastSearchRef.current;
    if (!params.query) {
      openFind(panel?.mode ?? 'find');
      return;
    }

    if (!panel) viewRef.current?.focus();
    runSearch('next');
  }

  function findPrevious(): void {
    const panel = findRef.current;
    const params = panel ?? lastSearchRef.current;
    if (!params.query) {
      openFind(panel?.mode ?? 'find');
      return;
    }

    if (!panel) viewRef.current?.focus();
    runSearch('previous');
  }

  function handleQueryChange(value: string): void {
    const current = findRef.current;
    if (!current) return;

    updateSearchDefaults({ query: value });
    commitFind({ ...current, query: value, message: null });

    if (!value) {
      activeIndexRef.current = -1;
      viewRef.current?.dispatch({ effects: setSearchHighlight.of(null) });
      updateFind({ count: 0, activeIndex: -1 });
      return;
    }

    runSearch('first', { query: value });
  }

  function handleReplacementChange(value: string): void {
    const current = findRef.current;
    if (!current) return;
    updateSearchDefaults({ replacement: value });
    commitFind({ ...current, replacement: value, message: null });
  }

  function handleCaseSensitiveChange(value: boolean): void {
    const current = findRef.current;
    if (!current) return;
    updateSearchDefaults({ caseSensitive: value });
    commitFind({ ...current, caseSensitive: value, message: null });
    activeIndexRef.current = -1;
    runSearch('first', { caseSensitive: value });
  }

  function handleWholeWordChange(value: boolean): void {
    const current = findRef.current;
    if (!current) return;
    updateSearchDefaults({ wholeWord: value });
    commitFind({ ...current, wholeWord: value, message: null });
    activeIndexRef.current = -1;
    runSearch('first', { wholeWord: value });
  }

  function handleWrapChange(value: boolean): void {
    const current = findRef.current;
    if (!current) return;
    updateSearchDefaults({ wrap: value });
    commitFind({ ...current, wrap: value, message: null });
    activeIndexRef.current = -1;
    runSearch('first', { wrap: value });
  }

  function handleReplace(): void {
    const view = viewRef.current;
    const current = findRef.current;
    if (!view || !current || !current.query) return;

    const options: SearchOptions = {
      caseSensitive: current.caseSensitive,
      wholeWord: current.wholeWord,
    };
    const matches = findMatches(view.state.doc.toString(), current.query, options);
    if (matches.length === 0) {
      runSearch('first');
      return;
    }

    const index = activeIndexRef.current;
    if (index < 0 || index >= matches.length) {
      runSearch('first');
      return;
    }

    const match = matches[index];
    skipSearchRefreshRef.current = true;
    view.dispatch({
      changes: { from: match.from, to: match.to, insert: current.replacement },
      selection: { anchor: match.from + current.replacement.length },
      annotations: isolateHistory.of('full'),
    });
    skipSearchRefreshRef.current = false;
    runSearch('next');
  }

  function handleReplaceAll(): void {
    const view = viewRef.current;
    const current = findRef.current;
    if (!view || !current || !current.query) return;

    const options: SearchOptions = {
      caseSensitive: current.caseSensitive,
      wholeWord: current.wholeWord,
    };
    const matches = findMatches(view.state.doc.toString(), current.query, options);
    if (matches.length === 0) {
      updateFind({ count: 0, activeIndex: -1, message: 'Sin resultados' });
      return;
    }

    skipSearchRefreshRef.current = true;
    view.dispatch({
      changes: matches.map((match) => ({
        from: match.from,
        to: match.to,
        insert: current.replacement,
      })),
      annotations: isolateHistory.of('full'),
    });
    skipSearchRefreshRef.current = false;
    activeIndexRef.current = -1;
    view.dispatch({ effects: setSearchHighlight.of(null) });
    updateFind({
      count: 0,
      activeIndex: -1,
      message: matches.length === 1 ? '1 reemplazo' : `${matches.length} reemplazos`,
    });
  }

  function executeEditorCommand(command: EditorMenuCommand): void {
    const view = viewRef.current;
    if (!view) return;

    switch (command) {
      case 'undo':
        undo(view);
        view.focus();
        break;
      case 'redo':
        redo(view);
        view.focus();
        break;
      case 'cut':
        void cutSelection(view)
          .then(() => view.focus())
          .catch(() => view.focus());
        break;
      case 'copy':
        void copySelection(view)
          .then(() => view.focus())
          .catch(() => view.focus());
        break;
      case 'paste':
        void pasteInto(view)
          .then(() => view.focus())
          .catch(() => view.focus());
        break;
      case 'delete':
        deleteSelectionOrCharacter(view);
        view.focus();
        break;
      case 'selectAll':
        selectAllText(view);
        view.focus();
        break;
      case 'find':
        openFind('find');
        break;
    }
  }

  callbacksRef.current = {
    onChange: (doc) => {
      const tabId = activeTabIdRef.current;
      const baseline = baselineRef.current.get(tabId) ?? null;
      const dirty = baseline ? !doc.eq(baseline) : doc.length > 0;

      if (dirtyRef.current.get(tabId) !== dirty) {
        dirtyRef.current.set(tabId, dirty);
        onDirtyChange(tabId, dirty);
      }

      onDocumentChange?.(tabId, doc);

      if (findRef.current?.query && !skipSearchRefreshRef.current) {
        scheduleSearchRefresh();
      }
    },
    onStatus: (status) => onStatusChange(status),
    onActiveDocument: (tabId, doc) => {
      if (previewActive) onActiveDocumentChange?.(tabId, doc);
    },
    onContextMenu: (position) => {
      const view = viewRef.current;
      view?.focus();
      const selection = view?.state.selection.main;
      setContextMenu({
        ...position,
        hasSelection: Boolean(selection && selection.from !== selection.to),
      });
    },
    onScrollActivity: () => onSessionActivity?.(),
  };

  // Create the single EditorView. Each tab keeps its own EditorState in statesRef.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const tabId = activeTabIdRef.current;
    const initialTab = tabsRef.current.find((tab) => tab.id === tabId);
    const created = createStateForTab(initialTab);
    statesRef.current.set(tabId, created.state);
    baselineRef.current.set(tabId, created.baseline);
    loadedRevisionsRef.current.set(tabId, initialTab?.loadRevision ?? 0);
    dirtyRef.current.set(tabId, false);

    const view = new EditorView({ state: created.state, parent: host });
    viewRef.current = view;
    callbacksRef.current.onStatus(computeEditorStatus(created.state));
    callbacksRef.current.onActiveDocument?.(tabId, created.state.doc);

    const initialScroll = initialTab?.scroll;
    if (initialScroll && (initialScroll.top !== 0 || initialScroll.left !== 0)) {
      const restore = () => {
        view.scrollDOM.scrollTop = initialScroll.top;
        view.scrollDOM.scrollLeft = initialScroll.left;
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restore);
      else restore();
    }

    const handleScroll = () => {
      scrollRef.current.set(activeTabIdRef.current, {
        top: view.scrollDOM.scrollTop,
        left: view.scrollDOM.scrollLeft,
      });
      callbacksRef.current.onScrollActivity?.();
    };
    view.scrollDOM.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      view.scrollDOM.removeEventListener('scroll', handleScroll);
      view.destroy();
      viewRef.current = null;
    };
  }, []);

  // Swap the active EditorState, preserving history, selection and scroll per tab.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    const previousId = activeTabIdRef.current;
    if (previousId === activeTabId) return;

    statesRef.current.set(previousId, view.state);
    scrollRef.current.set(previousId, {
      top: view.scrollDOM.scrollTop,
      left: view.scrollDOM.scrollLeft,
    });

    activeTabIdRef.current = activeTabId;
    const targetTab = tabsRef.current.find((tab) => tab.id === activeTabId);
    let nextState = statesRef.current.get(activeTabId);
    const revisionChanged =
      nextState !== undefined &&
      loadedRevisionsRef.current.get(activeTabId) !== (targetTab?.loadRevision ?? 0);

    if (!nextState || revisionChanged) {
      const created = createStateForTab(targetTab);
      nextState = created.state;
      baselineRef.current.set(activeTabId, created.baseline);
      dirtyRef.current.set(activeTabId, false);
      loadedRevisionsRef.current.set(activeTabId, targetTab?.loadRevision ?? 0);
      scrollRef.current.delete(activeTabId);
    }

    view.setState(nextState);
    view.dispatch({ effects: configEffects(configRef.current) });
    statesRef.current.set(activeTabId, view.state);

    const scroll = scrollRef.current.get(activeTabId) ?? targetTab?.scroll ?? { top: 0, left: 0 };
    const restore = () => {
      if (viewRef.current !== view) return;
      view.scrollDOM.scrollTop = scroll.top;
      view.scrollDOM.scrollLeft = scroll.left;
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(restore);
    } else {
      restore();
    }

    callbacksRef.current.onStatus(computeEditorStatus(view.state));
    callbacksRef.current.onActiveDocument?.(activeTabId, view.state.doc);

    if (findRef.current?.query) {
      runSearch('first');
    }
    // runSearch only depends on refs and stable state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabId]);

  const configKey = `${config.wordWrap}|${config.lineNumbers}|${config.fontFamily}|${config.fontSize}|${config.dark}`;

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    view.dispatch({ effects: configEffects(configRef.current) });
    statesRef.current.set(activeTabIdRef.current, view.state);
  }, [configKey]);

  // Load a document into an existing tab when its loadRevision changes.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;

    for (const tab of tabs) {
      if (!statesRef.current.has(tab.id)) continue;
      const loadedRevision = loadedRevisionsRef.current.get(tab.id);
      if (loadedRevision === undefined || loadedRevision === tab.loadRevision) continue;

      const created = createStateForTab(tab);
      const nextState = created.state;
      statesRef.current.set(tab.id, nextState);
      baselineRef.current.set(tab.id, created.baseline);
      dirtyRef.current.set(tab.id, false);
      loadedRevisionsRef.current.set(tab.id, tab.loadRevision);
      scrollRef.current.delete(tab.id);

      if (tab.id !== activeTabIdRef.current) continue;

      view.setState(nextState);
      view.dispatch({ effects: configEffects(configRef.current) });
      statesRef.current.set(tab.id, view.state);
      const restoreScroll = () => {
        if (viewRef.current !== view) return;
        view.scrollDOM.scrollTop = tab.scroll.top;
        view.scrollDOM.scrollLeft = tab.scroll.left;
      };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restoreScroll);
      else restoreScroll();
      activeIndexRef.current = -1;
      if (findRef.current?.query) {
        runSearch('first');
      } else {
        view.dispatch({ effects: setSearchHighlight.of(null) });
      }
      callbacksRef.current.onStatus(computeEditorStatus(view.state));
      callbacksRef.current.onActiveDocument?.(tab.id, view.state.doc);
      view.focus();
    }
    // runSearch only depends on refs and stable state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabs]);

  useEffect(() => {
    const ids = new Set(tabs.map((tab) => tab.id));
    for (const id of Array.from(statesRef.current.keys())) {
      if (ids.has(id)) continue;
      statesRef.current.delete(id);
      scrollRef.current.delete(id);
      baselineRef.current.delete(id);
      dirtyRef.current.delete(id);
      loadedRevisionsRef.current.delete(id);
    }
  }, [tabs]);

  useEffect(() => {
    if (!findState || !focusSearchInputRef.current) return;
    focusSearchInputRef.current = false;
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }, [findState]);

  const findOpen = findState !== null;

  useEffect(() => {
    if (!findOpen) return;

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;

      const target = event.target as HTMLElement | null;
      if (target?.closest?.('.context-menu')) return;

      event.preventDefault();
      event.stopPropagation();
      findRef.current = null;
      setFindState(null);
      activeIndexRef.current = -1;
      viewRef.current?.dispatch({ effects: setSearchHighlight.of(null) });
      viewRef.current?.focus();
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [findOpen]);

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    exec: executeEditorCommand,
    openFind,
    findNext,
    findPrevious,
    closeFind,
    getText: () => viewRef.current?.state.doc.toString() ?? '',
    getTabText: (tabId) => {
      if (tabId === activeTabIdRef.current) {
        return viewRef.current?.state.doc.toString() ?? '';
      }
      const state = statesRef.current.get(tabId);
      if (state) return state.doc.toString();
      return tabsRef.current.find((tab) => tab.id === tabId)?.documentText ?? '';
    },
    getTabViewSnapshot: (tabId) => {
      const activeView = tabId === activeTabIdRef.current ? viewRef.current : null;
      const state = activeView ? activeView.state : statesRef.current.get(tabId);
      const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
      const cursor = state
        ? {
            anchor: state.selection.main.anchor,
            head: state.selection.main.head,
          }
        : (tab?.cursor ?? { anchor: 0, head: 0 });
      const scroll = activeView
        ? {
            top: activeView.scrollDOM.scrollTop,
            left: activeView.scrollDOM.scrollLeft,
          }
        : (scrollRef.current.get(tabId) ?? tab?.scroll ?? { top: 0, left: 0 });
      return {
        text: state ? state.doc.toString() : (tab?.documentText ?? ''),
        cursor,
        scroll,
      };
    },
    markSaved: (tabId, savedText) => {
      const baseline = textFromString(savedText);
      baselineRef.current.set(tabId, baseline);
      const state =
        tabId === activeTabIdRef.current ? viewRef.current?.state : statesRef.current.get(tabId);
      const dirty = state ? !state.doc.eq(baseline) : false;
      if (dirtyRef.current.get(tabId) !== dirty) {
        dirtyRef.current.set(tabId, dirty);
        onDirtyChange(tabId, dirty);
      }
      return dirty;
    },
  }));

  const closeContextMenu = () => {
    setContextMenu(null);
    viewRef.current?.focus();
  };

  return (
    <>
      <div className="editor-host" ref={hostRef} />

      {findState ? (
        <FindPanel
          activeIndex={findState.activeIndex}
          caseSensitive={findState.caseSensitive}
          count={findState.count}
          inputRef={searchInputRef}
          message={findState.message}
          mode={findState.mode}
          onCaseSensitiveChange={handleCaseSensitiveChange}
          onClose={closeFind}
          onFindNext={() => runSearch('next')}
          onFindPrevious={() => runSearch('previous')}
          onQueryChange={handleQueryChange}
          onReplace={handleReplace}
          onReplaceAll={handleReplaceAll}
          onReplacementChange={handleReplacementChange}
          onWholeWordChange={handleWholeWordChange}
          onWrapChange={handleWrapChange}
          query={findState.query}
          replacement={findState.replacement}
          wholeWord={findState.wholeWord}
          wrap={findState.wrap}
        />
      ) : null}

      {contextMenu ? (
        <EditorContextMenu
          hasSelection={contextMenu.hasSelection}
          onClose={closeContextMenu}
          onCommand={(command) => {
            setContextMenu(null);
            executeEditorCommand(command);
          }}
          x={contextMenu.x}
          y={contextMenu.y}
        />
      ) : null}
    </>
  );
});
