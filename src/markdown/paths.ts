export const MARKDOWN_EXTENSIONS = ['md', 'markdown', 'mkd'] as const;

export const PREVIEW_DISABLED_REASON =
  'La vista previa solo está disponible para archivos .md, .markdown y .mkd.';

export function isMarkdownPath(path: string | null | undefined): boolean {
  if (!path) return false;
  const fileName = path.split(/[\\/]/).pop() ?? '';
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) return false;
  const extension = fileName.slice(dot + 1).toLowerCase();
  return (MARKDOWN_EXTENSIONS as readonly string[]).includes(extension);
}
