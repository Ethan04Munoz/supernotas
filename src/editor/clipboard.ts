import { deleteCharForward, isolateHistory, selectAll } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';
import { readClipboardText, writeClipboardText } from '../lib/platform';

function selectedText(view: EditorView): string | null {
  const { from, to } = view.state.selection.main;
  if (from === to) return null;
  return view.state.sliceDoc(from, to);
}

export async function copySelection(view: EditorView): Promise<boolean> {
  const text = selectedText(view);
  if (text === null) return false;

  await writeClipboardText(text);
  return true;
}

export async function cutSelection(view: EditorView): Promise<boolean> {
  const text = selectedText(view);
  if (text === null) return false;

  await writeClipboardText(text);
  const { from, to } = view.state.selection.main;
  view.dispatch({
    changes: { from, to },
    annotations: isolateHistory.of('full'),
  });
  return true;
}

export async function pasteInto(view: EditorView): Promise<boolean> {
  const text = await readClipboardText();
  if (text.length === 0) return false;

  view.dispatch({
    ...view.state.replaceSelection(text),
    annotations: isolateHistory.of('full'),
  });
  return true;
}

export function deleteSelectionOrCharacter(view: EditorView): boolean {
  const { from, to } = view.state.selection.main;
  if (from !== to) {
    view.dispatch({
      changes: { from, to },
      annotations: isolateHistory.of('full'),
    });
    return true;
  }

  return deleteCharForward(view);
}

export function selectAllText(view: EditorView): boolean {
  return selectAll(view);
}
