import { describe, expect, it } from 'vitest';
import {
  canEncodeWindows1252,
  ENCODING_LABELS,
  isWindows1252Representable,
  LINE_ENDING_LABELS,
} from './encodings';
import { fileErrorCode, fileErrorMessage, isFileOperationError } from './errors';
import {
  addRecentFile,
  areSamePath,
  fileTitleFromPath,
  MAX_RECENT_FILES,
  normalizePathKey,
  removeRecentFile,
  sanitizeRecentFiles,
  suggestedSavePath,
} from './paths';

describe('file encoding helpers', () => {
  it('exposes Spanish labels for every encoding and line ending', () => {
    expect(ENCODING_LABELS).toEqual({
      'utf-8': 'UTF-8',
      'utf-8-bom': 'UTF-8 con BOM',
      'utf-16le': 'UTF-16 LE',
      'utf-16be': 'UTF-16 BE',
      'windows-1252': 'ANSI',
    });
    expect(LINE_ENDING_LABELS).toEqual({ crlf: 'CRLF', lf: 'LF', cr: 'CR' });
  });

  it('detects which characters Windows-1252 can represent', () => {
    expect(canEncodeWindows1252('Hola mundo 123')).toBe(true);
    expect(canEncodeWindows1252('áéíóúüñÑ¿¡')).toBe(true);
    expect(canEncodeWindows1252('€ — “hola” ‘x’ … ™ œ Ž Ÿ Š')).toBe(true);
    expect(canEncodeWindows1252('\u0081\u008D\u008F\u0090\u009D')).toBe(true);

    expect(isWindows1252Representable('日')).toBe(false);
    expect(isWindows1252Representable('😀')).toBe(false);
    expect(isWindows1252Representable('Ω')).toBe(false);
    expect(isWindows1252Representable('\u0080')).toBe(false);
    expect(canEncodeWindows1252('café 日本')).toBe(false);
  });
});

describe('path and recent-file helpers', () => {
  it('normalizes Windows paths case-insensitively and across slashes', () => {
    expect(normalizePathKey(' C:/Notas/Uno.txt ')).toBe('c:\\notas\\uno.txt');
    expect(normalizePathKey('C:\\Notas\\\\Uno.txt')).toBe('c:\\notas\\uno.txt');
    expect(areSamePath('C:/Notas/Uno.txt', 'c:\\notas\\uno.txt')).toBe(true);
    expect(areSamePath('C:\\a.txt', 'C:\\b.txt')).toBe(false);
    expect(areSamePath(null, 'C:\\a.txt')).toBe(false);
    expect(areSamePath(undefined, undefined)).toBe(false);
  });

  it('derives file titles and default save paths', () => {
    expect(fileTitleFromPath('C:\\notas\\Nota.txt')).toBe('Nota.txt');
    expect(fileTitleFromPath('/home/notas/Nota.md')).toBe('Nota.md');
    expect(fileTitleFromPath('C:\\notas\\carpeta\\')).toBe('carpeta');
    expect(suggestedSavePath(null, 'Sin título')).toBe('Sin título.txt');
    expect(suggestedSavePath(null, 'léeme.md')).toBe('léeme.md');
    expect(suggestedSavePath('C:\\notas\\actual.txt', 'actual.txt')).toBe('C:\\notas\\actual.txt');
  });

  it('adds, removes, deduplicates and caps recent files', () => {
    const initial = Array.from(
      { length: MAX_RECENT_FILES },
      (_, index) => `C:\\notas\\${index}.txt`,
    );
    const added = addRecentFile(initial, 'C:/Notas/5.TXT');
    expect(added[0]).toBe('C:/Notas/5.TXT');
    expect(added).toHaveLength(MAX_RECENT_FILES);
    expect(added.filter((path) => path.toLowerCase().endsWith('5.txt'))).toHaveLength(1);

    const overflow = addRecentFile(initial, 'C:\\notas\\nuevo.txt');
    expect(overflow).toHaveLength(MAX_RECENT_FILES);
    expect(overflow[0]).toBe('C:\\notas\\nuevo.txt');
    expect(overflow).not.toContain('C:\\notas\\14.txt');

    expect(removeRecentFile(added, 'c:\\notas\\5.txt')).not.toContain('C:/Notas/5.TXT');
    expect(sanitizeRecentFiles(['  ', 'C:/a.txt', 'c:\\A.TXT', 'C:\\b.txt'])).toEqual([
      'C:/a.txt',
      'C:\\b.txt',
    ]);
  });
});

describe('file error helpers', () => {
  it('extracts codes and messages from Tauri file errors', () => {
    const error = { code: 'tooLarge', message: 'El archivo supera el límite de 10 MB.' };
    expect(isFileOperationError(error)).toBe(true);
    expect(fileErrorCode(error)).toBe('tooLarge');
    expect(fileErrorMessage(error)).toBe('El archivo supera el límite de 10 MB.');
    expect(fileErrorMessage(new Error('Fallo de permiso'))).toBe('Fallo de permiso');
    expect(fileErrorMessage('texto')).toBe('texto');
    expect(fileErrorMessage({})).toBe('Ha ocurrido un error inesperado al acceder al archivo.');
    expect(fileErrorCode(new Error('x'))).toBeNull();
  });
});
