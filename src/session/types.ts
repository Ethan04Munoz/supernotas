import { clampFontSize, DEFAULT_FONT_FAMILY, DEFAULT_FONT_SIZE } from '../editor/fonts';
import type { FileFingerprint } from '../files/fingerprint';
import type { LineEnding, TextEncoding } from '../files/encodings';
import type { ThemePreference } from '../lib/platform';

export const SCHEMA_VERSION = 1;

export type StartupMode = 'continue' | 'blank';

export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized: boolean;
}

export interface AppSettings {
  schemaVersion: number;
  startup: StartupMode;
  theme: ThemePreference;
  wordWrap: boolean;
  lineNumbers: boolean;
  statusBar: boolean;
  fontFamily: string;
  fontSize: number;
  window: WindowState | null;
  previewWidth: number;
}

export const DEFAULT_PREVIEW_WIDTH = 0.5;
export const PREVIEW_WIDTH_MIN = 0.25;
export const PREVIEW_WIDTH_MAX = 0.75;

export function clampPreviewWidth(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PREVIEW_WIDTH;
  return Math.min(PREVIEW_WIDTH_MAX, Math.max(PREVIEW_WIDTH_MIN, value));
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  schemaVersion: SCHEMA_VERSION,
  startup: 'continue',
  theme: 'system',
  wordWrap: true,
  lineNumbers: false,
  statusBar: true,
  fontFamily: DEFAULT_FONT_FAMILY,
  fontSize: DEFAULT_FONT_SIZE,
  window: null,
  previewWidth: DEFAULT_PREVIEW_WIDTH,
};

export interface CursorState {
  anchor: number;
  head: number;
}

export interface ScrollState {
  top: number;
  left: number;
}

export interface SessionTab {
  id: string;
  title: string;
  path: string | null;
  encoding: TextEncoding;
  lineEnding: LineEnding;
  savedEncoding: TextEncoding;
  savedLineEnding: LineEnding;
  dirty: boolean;
  contentDirty: boolean;
  cursor: CursorState;
  scroll: ScrollState;
  zoom: number;
  savedFingerprint: FileFingerprint | null;
  previewOpen?: boolean;
}

export interface SessionFile {
  schemaVersion: number;
  tabs: SessionTab[];
  activeTabId: string | null;
  nextTabNumber: number;
}

export interface DraftContent {
  tabId: string;
  text: string;
}

export interface SessionBundle {
  session: SessionFile | null;
  drafts: DraftContent[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeWindowState(value: unknown): WindowState | null {
  if (!isRecord(value)) return null;
  const { x, y, width, height, maximized } = value;
  if (
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof y !== 'number' ||
    !Number.isFinite(y) ||
    typeof width !== 'number' ||
    !Number.isFinite(width) ||
    width <= 0 ||
    typeof height !== 'number' ||
    !Number.isFinite(height) ||
    height <= 0 ||
    typeof maximized !== 'boolean'
  ) {
    return null;
  }
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.max(1, Math.round(width)),
    height: Math.max(1, Math.round(height)),
    maximized,
  };
}

export function normalizeSettings(value: unknown): AppSettings {
  if (!isRecord(value)) return { ...DEFAULT_APP_SETTINGS };
  const theme =
    value.theme === 'light' || value.theme === 'dark' || value.theme === 'system'
      ? value.theme
      : DEFAULT_APP_SETTINGS.theme;
  const fontFamily =
    typeof value.fontFamily === 'string' && value.fontFamily.trim().length > 0
      ? value.fontFamily
      : DEFAULT_APP_SETTINGS.fontFamily;
  const fontSize =
    typeof value.fontSize === 'number' && Number.isFinite(value.fontSize)
      ? clampFontSize(value.fontSize)
      : DEFAULT_APP_SETTINGS.fontSize;

  return {
    schemaVersion: SCHEMA_VERSION,
    startup: value.startup === 'blank' ? 'blank' : 'continue',
    theme,
    wordWrap: typeof value.wordWrap === 'boolean' ? value.wordWrap : DEFAULT_APP_SETTINGS.wordWrap,
    lineNumbers:
      typeof value.lineNumbers === 'boolean' ? value.lineNumbers : DEFAULT_APP_SETTINGS.lineNumbers,
    statusBar:
      typeof value.statusBar === 'boolean' ? value.statusBar : DEFAULT_APP_SETTINGS.statusBar,
    fontFamily,
    fontSize,
    window: normalizeWindowState(value.window),
    previewWidth:
      typeof value.previewWidth === 'number' && Number.isFinite(value.previewWidth)
        ? clampPreviewWidth(value.previewWidth)
        : DEFAULT_PREVIEW_WIDTH,
  };
}
