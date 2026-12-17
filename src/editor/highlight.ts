import { StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { findMatches, type SearchOptions } from './search';

export interface SearchHighlightConfig {
  query: string;
  options: SearchOptions;
  activeIndex: number;
}

interface SearchHighlightState extends SearchHighlightConfig {
  decorations: DecorationSet;
}

/** Keeps rendering responsive when a query matches thousands of times. */
const MAX_HIGHLIGHTS = 4000;

const matchMark = Decoration.mark({ class: 'cm-search-match' });
const activeMark = Decoration.mark({ class: 'cm-search-match-active' });

function buildState(config: SearchHighlightConfig, text: string): SearchHighlightState {
  const matches = findMatches(text, config.query, config.options);
  const activeIndex =
    matches.length === 0 ? -1 : Math.min(Math.max(config.activeIndex, 0), matches.length - 1);
  const ranges = matches
    .slice(0, MAX_HIGHLIGHTS)
    .map((match, index) =>
      (index === activeIndex ? activeMark : matchMark).range(match.from, match.to),
    );

  return {
    ...config,
    activeIndex,
    decorations: Decoration.set(ranges, true),
  };
}

export const setSearchHighlight = StateEffect.define<SearchHighlightConfig | null>();

/**
 * Holds the current search decorations. Document edits map the existing
 * decorations so typing stays cheap; explicit searches rebuild them.
 */
export const searchHighlightField = StateField.define<SearchHighlightState | null>({
  create: () => null,
  update(value, transaction) {
    let next = value;
    let rebuilt = false;

    for (const effect of transaction.effects) {
      if (effect.is(setSearchHighlight)) {
        next = effect.value ? buildState(effect.value, transaction.state.doc.toString()) : null;
        rebuilt = true;
      }
    }

    if (!rebuilt && next && transaction.docChanged) {
      next = { ...next, decorations: next.decorations.map(transaction.changes) };
    }

    return next;
  },
  provide: (field) =>
    EditorView.decorations.from(field, (value) => value?.decorations ?? Decoration.none),
});
