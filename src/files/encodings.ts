export const TEXT_ENCODINGS = [
  'utf-8',
  'utf-8-bom',
  'utf-16le',
  'utf-16be',
  'windows-1252',
] as const;

export type TextEncoding = (typeof TEXT_ENCODINGS)[number];

export const LINE_ENDINGS = ['crlf', 'lf', 'cr'] as const;

export type LineEnding = (typeof LINE_ENDINGS)[number];

export const DEFAULT_ENCODING: TextEncoding = 'utf-8';
export const DEFAULT_LINE_ENDING: LineEnding = 'crlf';

export const ENCODING_LABELS: Record<TextEncoding, string> = {
  'utf-8': 'UTF-8',
  'utf-8-bom': 'UTF-8 con BOM',
  'utf-16le': 'UTF-16 LE',
  'utf-16be': 'UTF-16 BE',
  'windows-1252': 'ANSI',
};

export const LINE_ENDING_LABELS: Record<LineEnding, string> = {
  crlf: 'CRLF',
  lf: 'LF',
  cr: 'CR',
};

/**
 * Characters mapped by Windows-1252 in 0x80-0x9F plus the five undefined
 * code points that round-trip as C1 controls.
 */
const WINDOWS_1252_SPECIAL = new Set([
  '\u20AC',
  '\u0081',
  '\u201A',
  '\u0192',
  '\u201E',
  '\u2026',
  '\u2020',
  '\u2021',
  '\u02C6',
  '\u2030',
  '\u0160',
  '\u2039',
  '\u0152',
  '\u008D',
  '\u017D',
  '\u008F',
  '\u0090',
  '\u2018',
  '\u2019',
  '\u201C',
  '\u201D',
  '\u2022',
  '\u2013',
  '\u2014',
  '\u02DC',
  '\u2122',
  '\u0161',
  '\u203A',
  '\u0153',
  '\u009D',
  '\u017E',
  '\u0178',
]);

export function isWindows1252Representable(character: string): boolean {
  const code = character.codePointAt(0);
  if (code === undefined) return true;
  if (code <= 0x7f || (code >= 0xa0 && code <= 0xff)) return true;
  return WINDOWS_1252_SPECIAL.has(character);
}

export function canEncodeWindows1252(text: string): boolean {
  for (const character of text) {
    if (!isWindows1252Representable(character)) return false;
  }
  return true;
}
