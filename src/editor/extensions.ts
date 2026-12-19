import { defaultKeymap, history, historyKeymap, insertNewline, redo } from '@codemirror/commands';
import {
  Compartment,
  EditorState,
  type Extension,
  type StateEffect,
  type Text,
} from '@codemirror/state';
import { drawSelection, dropCursor, EditorView, keymap, lineNumbers } from '@codemirror/view';
import { searchHighlightField } from './highlight';
import { copySelection, cutSelection, pasteInto, selectAllText } from './clipboard';
import { computeEditorStatus, type EditorStatus } from './status';

export interface EditorConfig {
  wordWrap: boolean;
  lineNumbers: boolean;
  fontFamily: string;
  /** Effective font size in CSS pixels, including the per-tab zoom. */
  fontSize: number;
  dark: boolean;
}

export interface EditorCallbacks {
  onChange: (doc: Text) => void;
  onStatus: (status: EditorStatus) => void;
  onContextMenu: (position: { x: number; y: number }) => void;
  onScrollActivity?: () => void;
  onActiveDocument?: (tabId: string, doc: Text) => void;
}

const wrapCompartment = new Compartment();
const lineNumbersCompartment = new Compartment();
const themeCompartment = new Compartment();

/** Tab inserts a real tab character, replacing the selection like Notepad. */
export function insertLiteralTab(view: EditorView): boolean {
  view.dispatch(view.state.replaceSelection('\t'));
  return true;
}

function editorTheme(config: EditorConfig): Extension {
  return EditorView.theme(
    {
      '&': {
        height: '100%',
        backgroundColor: 'var(--bg-content)',
        color: 'var(--text-primary)',
        fontFamily: config.fontFamily,
        fontSize: `${config.fontSize}px`,
      },
      '&.cm-focused': {
        outline: 'none',
      },
      '.cm-scroller': {
        fontFamily: 'inherit',
        lineHeight: '1.55',
        overflow: 'auto',
      },
      '.cm-content': {
        padding: '8px 0',
        caretColor: 'var(--text-primary)',
      },
      '.cm-line': {
        padding: '0 16px',
      },
      '.cm-gutters': {
        borderRight: '1px solid var(--border)',
        backgroundColor: 'var(--bg-content)',
        color: 'var(--text-tertiary)',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 8px 0 12px',
      },
      '.cm-activeLine, .cm-activeLineGutter': {
        backgroundColor: 'transparent',
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--text-primary)',
      },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
        backgroundColor: 'var(--accent-soft)',
      },
      '.cm-search-match': {
        borderRadius: '2px',
        backgroundColor: 'var(--search-match)',
      },
      '.cm-search-match-active': {
        borderRadius: '2px',
        backgroundColor: 'var(--search-match-active)',
      },
      '.cm-panels': {
        backgroundColor: 'var(--bg-surface)',
        color: 'var(--text-primary)',
      },
    },
    { dark: config.dark },
  );
}

export function configEffects(config: EditorConfig): StateEffect<unknown>[] {
  return [
    wrapCompartment.reconfigure(config.wordWrap ? EditorView.lineWrapping : []),
    lineNumbersCompartment.reconfigure(config.lineNumbers ? lineNumbers() : []),
    themeCompartment.reconfigure(editorTheme(config)),
  ];
}

export function createEditorExtensions(
  config: EditorConfig,
  callbacks: { current: EditorCallbacks },
): Extension[] {
  return [
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.tabSize.of(4),
    searchHighlightField,
    EditorView.contentAttributes.of({
      'aria-label': 'Editor de texto',
      'aria-multiline': 'true',
      autocapitalize: 'off',
      autocomplete: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
    }),
    keymap.of([
      { key: 'Tab', run: insertLiteralTab, preventDefault: true },
      { key: 'Shift-Tab', run: () => true, preventDefault: true },
      { key: 'Enter', run: insertNewline, preventDefault: true },
      { key: 'Mod-a', run: selectAllText, preventDefault: true },
      {
        key: 'Mod-c',
        run: (view) => {
          void copySelection(view).catch(() => undefined);
          return true;
        },
        preventDefault: true,
      },
      {
        key: 'Mod-x',
        run: (view) => {
          void cutSelection(view).catch(() => undefined);
          return true;
        },
        preventDefault: true,
      },
      {
        key: 'Mod-v',
        run: (view) => {
          void pasteInto(view).catch(() => undefined);
          return true;
        },
        preventDefault: true,
      },
      { key: 'Mod-Shift-z', run: redo, preventDefault: true },
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    wrapCompartment.of(config.wordWrap ? EditorView.lineWrapping : []),
    lineNumbersCompartment.of(config.lineNumbers ? lineNumbers() : []),
    themeCompartment.of(editorTheme(config)),
    EditorView.updateListener.of((update) => {
      const current = callbacks.current;

      if (update.docChanged) {
        current.onChange(update.state.doc);
      }

      if (update.docChanged || update.selectionSet) {
        current.onStatus(computeEditorStatus(update.state));
      }
    }),
    EditorView.domEventHandlers({
      contextmenu: (event) => {
        event.preventDefault();
        callbacks.current.onContextMenu({ x: event.clientX, y: event.clientY });
        return true;
      },
    }),
  ];
}
