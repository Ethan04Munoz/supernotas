import { describe, expect, it } from 'vitest';
import { isMarkdownPath, MARKDOWN_EXTENSIONS } from './paths';
import { renderMarkdown } from './render';
import { classifyImageSource, isAllowedExternalUrl } from './urls';

function html(source: string, options?: Parameters<typeof renderMarkdown>[1]): string {
  return renderMarkdown(source, options).html;
}

function fragment(source: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = source;
  return container;
}

describe('markdown paths and URLs', () => {
  it('recognizes only the supported Markdown extensions', () => {
    expect(MARKDOWN_EXTENSIONS).toEqual(['md', 'markdown', 'mkd']);
    expect(isMarkdownPath('C:\\notas\\README.md')).toBe(true);
    expect(isMarkdownPath('/tmp/nota.MARKDOWN')).toBe(true);
    expect(isMarkdownPath('C:\\notas\\apunte.mkd')).toBe(true);
    expect(isMarkdownPath('C:\\notas\\nota.txt')).toBe(false);
    expect(isMarkdownPath('C:\\notas\\nota.md.txt')).toBe(false);
    expect(isMarkdownPath('C:\\notas\\carpeta.md\\nota')).toBe(false);
    expect(isMarkdownPath('C:\\notas\\.md')).toBe(false);
    expect(isMarkdownPath(null)).toBe(false);
    expect(isMarkdownPath('')).toBe(false);
  });

  it('allows only http, https and mailto external links', () => {
    expect(isAllowedExternalUrl('https://example.com/a?b=1')).toBe(true);
    expect(isAllowedExternalUrl('http://example.com')).toBe(true);
    expect(isAllowedExternalUrl('mailto:persona@example.com')).toBe(true);
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedExternalUrl('data:text/html,hola')).toBe(false);
    expect(isAllowedExternalUrl('file:///C:/nota.txt')).toBe(false);
    expect(isAllowedExternalUrl('relative/nota.md')).toBe(false);
    expect(isAllowedExternalUrl('')).toBe(false);
    expect(isAllowedExternalUrl('no es una url')).toBe(false);
  });

  it('classifies local, remote and blocked image sources', () => {
    expect(classifyImageSource('imagenes/foto.png')).toBe('local');
    expect(classifyImageSource('./foto%20uno.png')).toBe('local');
    expect(classifyImageSource('https://example.com/foto.png')).toBe('remote');
    expect(classifyImageSource('http://example.com/foto.png')).toBe('remote');
    expect(classifyImageSource('//example.com/foto.png')).toBe('remote');
    expect(classifyImageSource('data:image/png;base64,AAAA')).toBe('blocked');
    expect(classifyImageSource('javascript:alert(1)')).toBe('blocked');
    expect(classifyImageSource('file:///C:/foto.png')).toBe('blocked');
    expect(classifyImageSource('/absoluta/foto.png')).toBe('blocked');
    expect(classifyImageSource('C:/fotos/foto.png')).toBe('blocked');
    expect(classifyImageSource('')).toBe('blocked');
  });
});

describe('Markdown rendering', () => {
  it('renders GFM headings, lists, tables, quotes, strikethrough and autolinks', () => {
    const output = html(
      [
        '# Título',
        '',
        '- uno',
        '- dos',
        '',
        '| Nombre | Valor |',
        '| --- | --- |',
        '| A | 1 |',
        '',
        '> cita',
        '',
        '~~tachado~~ y https://example.com',
      ].join('\n'),
    );
    const root = fragment(output);

    expect(root.querySelector('h1')?.textContent).toBe('Título');
    expect(root.querySelectorAll('ul li')).toHaveLength(2);
    expect(root.querySelectorAll('table tbody tr')).toHaveLength(1);
    expect(root.querySelector('table th')?.textContent).toBe('Nombre');
    expect(root.querySelector('blockquote')?.textContent?.trim()).toBe('cita');
    expect(root.querySelector('s, del')?.textContent).toBe('tachado');
    const autolink = root.querySelector('a');
    expect(autolink?.getAttribute('href')).toBe('https://example.com');
    expect(autolink?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('renders read-only task list checkboxes', () => {
    const output = html('- [x] lista\n- [ ] pendiente\n');
    const root = fragment(output);
    const checkboxes = Array.from(
      root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
    );

    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0].checked).toBe(true);
    expect(checkboxes[1].checked).toBe(false);
    for (const checkbox of checkboxes) {
      expect(checkbox.disabled).toBe(true);
      expect(checkbox.getAttribute('aria-readonly')).toBe('true');
    }
    expect(root.querySelectorAll('li.task-list-item')).toHaveLength(2);
    expect(root.textContent).not.toContain('[x]');
    expect(root.textContent).toContain('lista');
    expect(root.textContent).toContain('pendiente');
  });

  it('highlights fenced code and escapes unknown languages', () => {
    const highlighted = fragment(html('```js\nconst valor = 1;\n```'));
    const code = highlighted.querySelector('pre.markdown-code code');
    expect(code?.className).toContain('hljs');
    expect(code?.className).toContain('language-js');
    expect(code?.innerHTML).toContain('hljs-');

    const plain = fragment(html('```desconocido\n<script>alert(1)</script>\n```'));
    const plainCode = plain.querySelector('pre.markdown-code code');
    expect(plainCode?.textContent).toContain('<script>alert(1)</script>');
    expect(plainCode?.querySelector('script')).toBeNull();
  });

  it('disables raw HTML and blocks unsafe links', () => {
    const output = html(
      [
        '<script>alert("x")</script>',
        '',
        '<img src="x" onerror="alert(1)">',
        '',
        '[malo](javascript:alert(1))',
        '',
        '[dato](data:text/html,hola)',
        '',
        '[relativo](otra.md)',
        '',
        '[bueno](https://example.com)',
      ].join('\n'),
    );
    const root = fragment(output);

    expect(output).not.toContain('<script');
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<script>alert("x")</script>');
    expect(root.textContent).toContain('<img src="x" onerror="alert(1)">');

    const anchors = Array.from(root.querySelectorAll('a'));
    const good = anchors.find((anchor) => anchor.getAttribute('href') === 'https://example.com');
    expect(good).toBeDefined();
    const blocked = anchors.filter((anchor) => !anchor.getAttribute('href'));
    expect(blocked).toHaveLength(1);
    expect(blocked[0].textContent).toBe('relativo');
    for (const anchor of blocked) {
      expect(anchor.className).toContain('markdown-link-blocked');
      expect(anchor.getAttribute('aria-disabled')).toBe('true');
    }
    expect(root.querySelector('a[href^="javascript"]')).toBeNull();
    expect(root.querySelector('a[href^="data:"]')).toBeNull();
    expect(root.textContent).toContain('[malo](javascript:alert(1))');
    expect(root.textContent).toContain('[dato](data:text/html,hola)');
  });

  it('renders local image placeholders and resolved data URLs', () => {
    const source = [
      '![foto](imagenes/foto.png)',
      '',
      '![remota](https://example.com/foto.png)',
      '',
      '![absoluta](/absoluta/foto.png)',
      '',
      '![dato](data:image/png;base64,AAAA)',
      '',
      '![ausente](falta.png)',
    ].join('\n');

    const pending = renderMarkdown(source);
    expect(pending.localImages).toEqual(expect.arrayContaining(['imagenes/foto.png', 'falta.png']));
    const pendingRoot = fragment(pending.html);
    expect(pendingRoot.querySelector('img')).toBeNull();
    expect(pendingRoot.querySelector('[data-image-status="loading"]')).not.toBeNull();
    expect(pendingRoot.querySelector('[data-image-status="remote"]')?.textContent).toContain(
      'Imagen remota no cargada: remota',
    );
    expect(pendingRoot.querySelector('[data-image-status="blocked"]')?.textContent).toContain(
      'Imagen no permitida: absoluta',
    );
    expect(pendingRoot.textContent).toContain('![dato](data:image/png;base64,AAAA)');
    expect(pending.html).not.toContain('https://example.com/foto.png"');
    expect(pending.html).not.toContain('<img src="https://');

    const resolved = renderMarkdown(source, {
      resolveLocalImage: (imageSource) => {
        if (imageSource === 'imagenes/foto.png') {
          return { status: 'loaded', dataUrl: 'data:image/png;base64,QUJD' };
        }
        return { status: 'missing' };
      },
    });
    const resolvedRoot = fragment(resolved.html);
    expect(resolved.localImages).toEqual([]);
    const image = resolvedRoot.querySelector('img.markdown-local-image');
    expect(image?.getAttribute('src')).toBe('data:image/png;base64,QUJD');
    expect(image?.getAttribute('alt')).toBe('foto');
    expect(resolvedRoot.querySelector('[data-image-status="missing"]')?.textContent).toContain(
      'Imagen no disponible: ausente',
    );
  });

  it('sanitizes dangerous markup produced by extensions', () => {
    const output = html(
      '<a href="javascript:alert(1)">enlace</a>\n\n<iframe src="https://example.com"></iframe>\n',
    );
    const root = fragment(output);
    expect(output).not.toContain('<iframe');
    expect(root.querySelector('iframe')).toBeNull();
    expect(root.querySelector('a[href^="javascript"]')).toBeNull();
  });
});
