import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { computeEditorStatus } from './status';

describe('computeEditorStatus', () => {
  it('reports 1-based line and column with the document length', () => {
    const state = EditorState.create({ doc: 'uno\ndos\ncuatro' });
    expect(computeEditorStatus(state)).toEqual({
      line: 1,
      column: 1,
      selectionLength: 0,
      totalLength: 14,
    });
  });

  it('uses the head of the selection for line and column and measures the range', () => {
    const state = EditorState.create({
      doc: 'uno\ndos\ncuatro',
      selection: { anchor: 4, head: 7 },
    });
    expect(computeEditorStatus(state)).toEqual({
      line: 2,
      column: 4,
      selectionLength: 3,
      totalLength: 14,
    });
  });

  it('handles an empty document', () => {
    const state = EditorState.create({ doc: '' });
    expect(computeEditorStatus(state)).toEqual({
      line: 1,
      column: 1,
      selectionLength: 0,
      totalLength: 0,
    });
  });
});
