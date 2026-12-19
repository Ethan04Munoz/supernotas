import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';
import MarkdownIt from 'markdown-it';
import { classifyImageSource, isAllowedExternalUrl } from './urls';

export type LocalImageState = { status: 'loaded'; dataUrl: string } | { status: 'missing' };

export interface RenderMarkdownOptions {
  markdownPath?: string | null;
  resolveLocalImage?: (source: string) => LocalImageState | undefined;
}

export interface RenderedMarkdown {
  html: string;
  localImages: string[];
}

interface RenderEnvironment {
  resolveLocalImage?: (source: string) => LocalImageState | undefined;
  localImages: Set<string>;
}

function attrValue(
  token: { attrGet: (name: string) => string | number | null },
  name: string,
): string {
  const value = token.attrGet(name);
  return value === null || value === undefined ? '' : String(value);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function imagePlaceholder(
  status: 'remote' | 'blocked' | 'loading' | 'missing',
  alt: string,
  src: string,
  title: string,
): string {
  const label = alt.trim() || src || 'imagen';
  const prefix =
    status === 'remote'
      ? 'Imagen remota no cargada'
      : status === 'loading'
        ? 'Cargando imagen'
        : status === 'blocked'
          ? 'Imagen no permitida'
          : 'Imagen no disponible';
  const message = `${prefix}: ${label}`;
  const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
  return `<span class="markdown-image-placeholder" data-image-status="${status}" role="img" aria-label="${escapeHtml(message)}"${titleAttribute}>${escapeHtml(message)}</span>`;
}

const markdown = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: false,
  typographer: false,
});

markdown.validateLink = (url: string) =>
  isAllowedExternalUrl(url) || !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url.trim());

markdown.core.ruler.after('inline', 'task-lists', (state) => {
  const tokens = state.tokens;
  const itemStack: number[] = [];

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type === 'list_item_open') {
      itemStack.push(index);
      continue;
    }
    if (token.type === 'list_item_close') {
      itemStack.pop();
      continue;
    }
    if (token.type !== 'inline' || itemStack.length === 0) continue;
    if (!token.children || token.children.length === 0) continue;

    const first = token.children[0];
    if (first.type !== 'text') continue;
    const match = /^\[([ xX])\](?:\s+|$)/.exec(first.content);
    if (!match) continue;

    first.content = first.content.slice(match[0].length);
    const checkbox = new state.Token('task_checkbox', '', 0);
    checkbox.content = match[1].toLowerCase() === 'x' ? 'checked' : '';
    token.children.unshift(checkbox);

    const itemOpen = tokens[itemStack[itemStack.length - 1]];
    itemOpen.attrJoin('class', 'task-list-item');
  }
});

markdown.renderer.rules.task_checkbox = (tokens, idx) => {
  const checked = tokens[idx].content === 'checked';
  return `<input class="task-list-item-checkbox" type="checkbox" disabled aria-readonly="true"${checked ? ' checked' : ''} aria-label="${checked ? 'Tarea completada' : 'Tarea pendiente'}"> `;
};

const defaultLinkOpen =
  markdown.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

markdown.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const href = attrValue(token, 'href');
  if (isAllowedExternalUrl(href)) {
    token.attrSet('href', href);
    token.attrSet('rel', 'noopener noreferrer');
  } else {
    token.attrs = (token.attrs ?? []).filter(([name]) => name !== 'href' && name !== 'target');
    token.attrSet('class', 'markdown-link-blocked');
    token.attrSet('aria-disabled', 'true');
  }
  return defaultLinkOpen(tokens, idx, options, env, self);
};

markdown.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx];
  const info = token.info ? token.info.trim() : '';
  const language = info.split(/\s+/)[0] ?? '';
  const code = token.content;
  let highlighted: string;
  if (language && hljs.getLanguage(language)) {
    try {
      highlighted = hljs.highlight(code, { language, ignoreIllegals: true }).value;
    } catch {
      highlighted = escapeHtml(code);
    }
  } else {
    highlighted = escapeHtml(code);
  }
  const languageClass = language
    ? ` language-${language.toLowerCase().replace(/[^a-z0-9_-]/g, '')}`
    : '';
  return `<pre class="markdown-code"><code class="hljs${languageClass}">${highlighted}</code></pre>\n`;
};

markdown.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx];
  const src = attrValue(token, 'src');
  const alt = self.renderInlineAsText(token.children ?? [], options, env) || '';
  const title = attrValue(token, 'title');
  const kind = classifyImageSource(src);
  if (kind !== 'local') {
    return imagePlaceholder(kind, alt, src, title);
  }

  const context = env as unknown as RenderEnvironment;
  const resolved = context.resolveLocalImage?.(src);
  if (!resolved) {
    context.localImages.add(src);
    return imagePlaceholder('loading', alt, src, title);
  }
  if (resolved.status === 'loaded') {
    const titleAttribute = title ? ` title="${escapeHtml(title)}"` : '';
    return `<img class="markdown-local-image" src="${escapeHtml(resolved.dataUrl)}" alt="${escapeHtml(alt)}"${titleAttribute}>`;
  }
  return imagePlaceholder('missing', alt, src, title);
};

export function renderMarkdown(
  source: string,
  options: RenderMarkdownOptions = {},
): RenderedMarkdown {
  const environment: RenderEnvironment = {
    resolveLocalImage: options.resolveLocalImage,
    localImages: new Set<string>(),
  };
  const rawHtml = markdown.render(source, environment as unknown as Record<string, unknown>);
  const html = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['input'],
    ADD_ATTR: ['disabled', 'checked', 'type', 'rel', 'aria-readonly', 'aria-label', 'class'],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'meta', 'link', 'base'],
    FORBID_ATTR: ['style'],
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|mailto):|data:image\/(?:png|jpeg|gif|webp|bmp|avif|svg\+xml);base64,|[^a-z]|[a-z+.-]+(?:[^a-z+.:-]|$))/i,
  });

  return {
    html,
    localImages: Array.from(environment.localImages),
  };
}
