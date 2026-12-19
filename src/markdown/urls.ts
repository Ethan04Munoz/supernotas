export function isAllowedExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

export type ImageSourceKind = 'local' | 'remote' | 'blocked';

const SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function classifyImageSource(source: string): ImageSourceKind {
  const trimmed = source.trim();
  if (!trimmed) return 'blocked';
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('//') || lower.startsWith('http://') || lower.startsWith('https://')) {
    return 'remote';
  }
  if (SCHEME_PATTERN.test(trimmed)) return 'blocked';
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || /^[a-zA-Z]:[\\/]/.test(trimmed)) {
    return 'blocked';
  }
  return 'local';
}
