import type { EditorState } from '@codemirror/state';

export interface EditorStatus {
  line: number;
  column: number;
  selectionLength: number;
  totalLength: number;
}

export const EMPTY_EDITOR_STATUS: EditorStatus = {
  line: 1,
  column: 1,
  selectionLength: 0,
  totalLength: 0,
};

/** Line/column are 1-based, like Notepad's status bar. */
export function computeEditorStatus(state: EditorState): EditorStatus {
  const selection = state.selection.main;
  const line = state.doc.lineAt(selection.head);

  return {
    line: line.number,
    column: selection.head - line.from + 1,
    selectionLength: selection.to - selection.from,
    totalLength: state.doc.length,
  };
}
