import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { openExternalUrl } from '../lib/platform';
import { renderMarkdown, type LocalImageState } from '../markdown/render';
import { isAllowedExternalUrl } from '../markdown/urls';
import { loadPreviewImage } from '../preview/imageCache';

export const PREVIEW_RENDER_DELAY_MS = 160;

interface MarkdownPreviewProps {
  markdown: string;
  markdownPath: string;
  onRenderedChange?: (html: string) => void;
  onOpenExternalError?: (error: unknown) => void;
}

export function MarkdownPreview({
  markdown,
  markdownPath,
  onRenderedChange,
  onOpenExternalError,
}: MarkdownPreviewProps) {
  const [debouncedMarkdown, setDebouncedMarkdown] = useState(markdown);
  const [imageResults, setImageResults] = useState<Map<string, LocalImageState>>(() => new Map());

  const inFlightRef = useRef(new Set<string>());
  const mountedRef = useRef(true);
  const markdownPathRef = useRef(markdownPath);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (markdown === debouncedMarkdown) return;
    const timer = window.setTimeout(() => {
      setDebouncedMarkdown(markdown);
    }, PREVIEW_RENDER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [markdown, debouncedMarkdown]);

  useEffect(() => {
    markdownPathRef.current = markdownPath;
  }, [markdownPath]);

  const rendered = useMemo(
    () =>
      renderMarkdown(debouncedMarkdown, {
        markdownPath,
        resolveLocalImage: (source) => imageResults.get(`${markdownPath}\u0000${source}`),
      }),
    [debouncedMarkdown, imageResults, markdownPath],
  );

  useEffect(() => {
    onRenderedChange?.(rendered.html);
  }, [rendered.html, onRenderedChange]);

  useEffect(() => {
    if (!markdownPath) return;
    const pathAtStart = markdownPath;
    for (const source of rendered.localImages) {
      const key = `${markdownPath}\u0000${source}`;
      if (inFlightRef.current.has(key)) continue;
      inFlightRef.current.add(key);
      void loadPreviewImage(markdownPath, source).then((result) => {
        inFlightRef.current.delete(key);
        if (!mountedRef.current || markdownPathRef.current !== pathAtStart) return;
        setImageResults((current) => {
          if (current.get(key) === result) return current;
          const next = new Map(current);
          next.set(key, result);
          return next;
        });
      });
    }
  }, [rendered.localImages, markdownPath]);

  const handleClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    const anchor = target?.closest('a');
    if (!anchor) return;

    event.preventDefault();
    const href = anchor.getAttribute('href');
    if (!href || !isAllowedExternalUrl(href)) return;
    void openExternalUrl(href).catch((error) => onOpenExternalError?.(error));
  };

  const handleAuxClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('a')) event.preventDefault();
  };

  return (
    <div
      className="markdown-preview-body markdown-body"
      dangerouslySetInnerHTML={{ __html: rendered.html }}
      data-testid="markdown-preview-content"
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      role="document"
    />
  );
}
