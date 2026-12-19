import { readLocalImage } from '../lib/platform';
import type { LocalImageState } from '../markdown/render';

const cache = new Map<string, LocalImageState>();

function cacheKey(markdownPath: string, source: string): string {
  return `${markdownPath}\u0000${source}`;
}

export async function loadPreviewImage(
  markdownPath: string,
  source: string,
): Promise<LocalImageState> {
  const key = cacheKey(markdownPath, source);
  const cached = cache.get(key);
  if (cached) return cached;

  try {
    const image = await readLocalImage(markdownPath, source);
    const result: LocalImageState = {
      status: 'loaded',
      dataUrl: `data:${image.mime};base64,${image.base64}`,
    };
    cache.set(key, result);
    return result;
  } catch {
    return { status: 'missing' };
  }
}

export function clearPreviewImageCache(): void {
  cache.clear();
}
