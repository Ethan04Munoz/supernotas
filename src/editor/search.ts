export interface SearchOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
}

export interface SearchMatch {
  from: number;
  to: number;
}

export interface ReplaceAllResult {
  text: string;
  count: number;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Finds every non-overlapping occurrence of `query` in `text`.
 * The query is treated as literal text, never as a regular expression.
 */
export function findMatches(text: string, query: string, options: SearchOptions): SearchMatch[] {
  if (query.length === 0) return [];

  const escaped = escapeRegExp(query);
  const source = options.wholeWord ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped;
  const flags = options.caseSensitive ? 'gu' : 'giu';
  const regex = new RegExp(source, flags);
  const matches: SearchMatch[] = [];

  for (const match of text.matchAll(regex)) {
    const from = match.index ?? 0;
    matches.push({ from, to: from + match[0].length });
  }

  return matches;
}

/** Index of the first match ending after `from` (the match under the cursor counts), wrapping when asked. */
export function findNextMatchIndex(
  matches: ReadonlyArray<SearchMatch>,
  from: number,
  wrap = true,
): number {
  if (matches.length === 0) return -1;

  const index = matches.findIndex((match) => match.to > from);
  if (index !== -1) return index;
  return wrap ? 0 : -1;
}

/** Index of the last match starting before `from`, wrapping when asked. */
export function findPreviousMatchIndex(
  matches: ReadonlyArray<SearchMatch>,
  from: number,
  wrap = true,
): number {
  if (matches.length === 0) return -1;

  for (let index = matches.length - 1; index >= 0; index -= 1) {
    if (matches[index].from < from) return index;
  }

  return wrap ? matches.length - 1 : -1;
}

/** Replaces every match in one pass. The replacement is inserted literally. */
export function replaceAllMatches(
  text: string,
  query: string,
  replacement: string,
  options: SearchOptions,
): ReplaceAllResult {
  const matches = findMatches(text, query, options);
  if (matches.length === 0) return { text, count: 0 };

  let result = '';
  let cursor = 0;

  for (const match of matches) {
    result += text.slice(cursor, match.from);
    result += replacement;
    cursor = match.to;
  }

  result += text.slice(cursor);
  return { text: result, count: matches.length };
}
