import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const previewMocks = vi.hoisted(() => ({
  openExternalUrl: vi.fn(),
  loadPreviewImage: vi.fn(),
}));

vi.mock('../lib/platform', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/platform')>();
  return {
    ...actual,
    openExternalUrl: previewMocks.openExternalUrl,
  };
});

vi.mock('../preview/imageCache', () => ({
  loadPreviewImage: previewMocks.loadPreviewImage,
}));

import { MarkdownPreview, PREVIEW_RENDER_DELAY_MS } from './MarkdownPreview';

describe('MarkdownPreview', () => {
  beforeEach(() => {
    previewMocks.openExternalUrl.mockReset();
    previewMocks.openExternalUrl.mockResolvedValue(undefined);
    previewMocks.loadPreviewImage.mockReset();
    previewMocks.loadPreviewImage.mockResolvedValue({ status: 'missing' });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounces live updates by the configured delay', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <MarkdownPreview markdown="# Uno" markdownPath={'C:\\notas\\doc.md'} />,
    );

    expect(screen.getByRole('heading', { name: 'Uno' })).toBeInTheDocument();

    rerender(
      <MarkdownPreview markdown={'# Dos\n\n**fuerte**'} markdownPath={'C:\\notas\\doc.md'} />,
    );
    expect(screen.queryByRole('heading', { name: 'Dos' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Uno' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(PREVIEW_RENDER_DELAY_MS - 1);
    });
    expect(screen.queryByRole('heading', { name: 'Dos' })).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByRole('heading', { name: 'Dos' })).toBeInTheDocument();
    expect(screen.getByText('fuerte').tagName).toBe('STRONG');
  });

  it('reports rendered HTML changes', () => {
    const onRenderedChange = vi.fn();
    render(
      <MarkdownPreview
        markdown="# Hola"
        markdownPath={'C:\\notas\\doc.md'}
        onRenderedChange={onRenderedChange}
      />,
    );

    expect(onRenderedChange).toHaveBeenCalledWith(expect.stringContaining('<h1>Hola</h1>'));
  });

  it('loads local images asynchronously and shows a marker when missing', async () => {
    previewMocks.loadPreviewImage.mockImplementation(async (_path: string, source: string) =>
      source === 'imagenes/foto.png'
        ? { status: 'loaded', dataUrl: 'data:image/png;base64,QUJD' }
        : { status: 'missing' },
    );
    const { rerender } = render(
      <MarkdownPreview markdown="![foto](imagenes/foto.png)" markdownPath={'C:\\notas\\doc.md'} />,
    );

    expect(
      screen.getByTestId('markdown-preview-content').querySelector('[data-image-status="loading"]'),
    ).not.toBeNull();
    await waitFor(() =>
      expect(previewMocks.loadPreviewImage).toHaveBeenCalledWith(
        'C:\\notas\\doc.md',
        'imagenes/foto.png',
      ),
    );
    const image = await waitFor(() => {
      const found = screen
        .getByTestId('markdown-preview-content')
        .querySelector<HTMLImageElement>('img.markdown-local-image');
      expect(found).not.toBeNull();
      return found as HTMLImageElement;
    });
    expect(image.getAttribute('src')).toBe('data:image/png;base64,QUJD');
    expect(image.getAttribute('alt')).toBe('foto');

    rerender(
      <MarkdownPreview markdown={'![falta](otra.png)'} markdownPath={'C:\\notas\\otro.md'} />,
    );
    await waitFor(() =>
      expect(previewMocks.loadPreviewImage).toHaveBeenCalledWith('C:\\notas\\otro.md', 'otra.png'),
    );
    await waitFor(() => {
      const placeholder = screen
        .getByTestId('markdown-preview-content')
        .querySelector('[data-image-status="missing"]');
      expect(placeholder?.textContent).toContain('Imagen no disponible: falta');
    });
  });

  it('opens only allowed external links through the bridge and never navigates', async () => {
    const onOpenExternalError = vi.fn();
    render(
      <MarkdownPreview
        markdown={'[externo](https://example.com)\n\n[malo](javascript:alert(1))'}
        markdownPath={'C:\\notas\\doc.md'}
        onOpenExternalError={onOpenExternalError}
      />,
    );
    const content = screen.getByTestId('markdown-preview-content');
    const external = content.querySelector<HTMLAnchorElement>('a[href="https://example.com"]');
    const blocked = content.querySelector<HTMLAnchorElement>('a.markdown-link-blocked');
    expect(external).not.toBeNull();
    expect(blocked).toBeNull();
    expect(content.textContent).toContain('[malo](javascript:alert(1))');

    expect(fireEvent.click(external as HTMLAnchorElement)).toBe(false);
    expect(previewMocks.openExternalUrl).toHaveBeenCalledWith('https://example.com');

    const auxEvent = new MouseEvent('auxclick', {
      bubbles: true,
      cancelable: true,
      button: 1,
    });
    expect(fireEvent(external as HTMLAnchorElement, auxEvent)).toBe(false);
    expect(previewMocks.openExternalUrl).toHaveBeenCalledTimes(1);

    previewMocks.openExternalUrl.mockRejectedValueOnce(new Error('sin navegador'));
    fireEvent.click(external as HTMLAnchorElement);
    await waitFor(() =>
      expect(onOpenExternalError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'sin navegador' }),
      ),
    );
  });
});
