export const MAX_RECENT_FILES = 15;

/** Comparison key for Windows paths: case-insensitive and slash-normalized. */
export function normalizePathKey(path: string): string {
  return path
    .trim()
    .replace(/[\\/]+/g, '\\')
    .replace(/\\+$/, '')
    .toLowerCase();
}

export function areSamePath(first: string | null | undefined, second: string | null | undefined) {
  if (!first || !second) return false;
  return normalizePathKey(first) === normalizePathKey(second);
}

export function fileTitleFromPath(path: string): string {
  const trimmed = path.trim().replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

export function suggestedSavePath(path: string | null, title: string): string {
  if (path) return path;
  return /\.[a-z0-9]{1,10}$/i.test(title) ? title : `${title}.txt`;
}

export function addRecentFile(files: readonly string[], path: string): string[] {
  return [path, ...files.filter((candidate) => !areSamePath(candidate, path))].slice(
    0,
    MAX_RECENT_FILES,
  );
}

export function removeRecentFile(files: readonly string[], path: string): string[] {
  return files.filter((candidate) => !areSamePath(candidate, path));
}

export function sanitizeRecentFiles(files: readonly string[]): string[] {
  const result: string[] = [];
  for (const file of files) {
    const trimmed = file.trim();
    if (!trimmed) continue;
    if (result.some((candidate) => areSamePath(candidate, trimmed))) continue;
    result.push(trimmed);
    if (result.length >= MAX_RECENT_FILES) break;
  }
  return result;
}
