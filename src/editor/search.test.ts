import { describe, expect, it } from 'vitest';
import {
  findMatches,
  findNextMatchIndex,
  findPreviousMatchIndex,
  replaceAllMatches,
} from './search';

const exact = { caseSensitive: true, wholeWord: false };
const ignoreCase = { caseSensitive: false, wholeWord: false };

describe('findMatches', () => {
  it('returns every occurrence with absolute positions', () => {
    expect(findMatches('uno dos uno', 'uno', exact)).toEqual([
      { from: 0, to: 3 },
      { from: 8, to: 11 },
    ]);
  });

  it('ignores case when case sensitivity is disabled', () => {
    expect(findMatches('Uno UNO uno', 'uno', ignoreCase)).toHaveLength(3);
    expect(findMatches('Uno UNO uno', 'uno', exact)).toHaveLength(1);
  });

  it('matches whole words only when requested', () => {
    const wholeWord = { caseSensitive: true, wholeWord: true };
    expect(findMatches('sol solo sol', 'sol', wholeWord)).toEqual([
      { from: 0, to: 3 },
      { from: 9, to: 12 },
    ]);
    expect(findMatches('_sol sol_', 'sol', wholeWord)).toHaveLength(0);
  });

  it('treats the query as literal text', () => {
    expect(findMatches('a.b axb a.b', 'a.b', exact)).toEqual([
      { from: 0, to: 3 },
      { from: 8, to: 11 },
    ]);
    expect(findMatches('precio $5', '$5', exact)).toEqual([{ from: 7, to: 9 }]);
  });

  it('does not return overlapping matches and handles empty queries', () => {
    expect(findMatches('aaaa', 'aa', exact)).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 4 },
    ]);
    expect(findMatches('texto', '', exact)).toEqual([]);
  });
});

describe('findNextMatchIndex and findPreviousMatchIndex', () => {
  const matches = [
    { from: 0, to: 3 },
    { from: 10, to: 13 },
    { from: 20, to: 23 },
  ];

  it('finds the next match at or after the position', () => {
    expect(findNextMatchIndex(matches, 0)).toBe(0);
    expect(findNextMatchIndex(matches, 3)).toBe(1);
    expect(findNextMatchIndex(matches, 21)).toBe(2);
  });

  it('wraps around or stops at the end', () => {
    expect(findNextMatchIndex(matches, 23)).toBe(0);
    expect(findNextMatchIndex(matches, 23, false)).toBe(-1);
  });

  it('finds the previous match ending at or before the position', () => {
    expect(findPreviousMatchIndex(matches, 23)).toBe(2);
    expect(findPreviousMatchIndex(matches, 13)).toBe(1);
    expect(findPreviousMatchIndex(matches, 0)).toBe(2);
    expect(findPreviousMatchIndex(matches, 0, false)).toBe(-1);
  });

  it('returns -1 when there are no matches', () => {
    expect(findNextMatchIndex([], 0)).toBe(-1);
    expect(findPreviousMatchIndex([], 0)).toBe(-1);
  });
});

describe('replaceAllMatches', () => {
  it('replaces every match and reports the count', () => {
    expect(replaceAllMatches('uno dos uno', 'uno', 'dos', exact)).toEqual({
      text: 'dos dos dos',
      count: 2,
    });
  });

  it('inserts the replacement literally, including dollar signs', () => {
    expect(replaceAllMatches('a a', 'a', '$&', exact)).toEqual({ text: '$& $&', count: 2 });
  });

  it('keeps case handling and whole-word rules', () => {
    expect(replaceAllMatches('Uno uno solo', 'uno', 'X', ignoreCase)).toEqual({
      text: 'X X solo',
      count: 2,
    });
    expect(
      replaceAllMatches('sol solo sol', 'sol', 'X', { caseSensitive: true, wholeWord: true }),
    ).toEqual({ text: 'X solo X', count: 2 });
  });

  it('returns the original text when nothing matches', () => {
    expect(replaceAllMatches('texto', 'zzz', 'X', exact)).toEqual({ text: 'texto', count: 0 });
  });
});
