import { clampZoom, DEFAULT_ZOOM } from '../editor/fonts';
import {
  DEFAULT_ENCODING,
  DEFAULT_LINE_ENDING,
  LINE_ENDINGS,
  TEXT_ENCODINGS,
  type LineEnding,
  type TextEncoding,
} from '../files/encodings';
import { fileErrorCode, fileErrorMessage } from '../files/errors';
import { sameFingerprint, type FileFingerprint } from '../files/fingerprint';
import { fileTitleFromPath } from '../files/paths';
import { isMarkdownPath } from '../markdown/paths';
import {
  computeTabDirty,
  createUntitledTab,
  type Tab,
  type TabCursor,
  type TabScroll,
} from '../state/tabs';
import {
  SCHEMA_VERSION,
  type CursorState,
  type ScrollState,
  type SessionBundle,
  type SessionTab,
} from './types';

export interface RestoreDocument {
  path: string;
  text: string;
  encoding: TextEncoding;
  lineEnding: LineEnding;
  fingerprint?: FileFingerprint | null;
}

export interface RestoredSession {
  tabs: Tab[];
  activeTabId: string;
  nextTabNumber: number;
  zoom: Record<string, number>;
  notices: string[];
}

function isEncoding(value: unknown): value is TextEncoding {
  return typeof value === 'string' && (TEXT_ENCODINGS as readonly string[]).includes(value);
}

function isLineEnding(value: unknown): value is LineEnding {
  return typeof value === 'string' && (LINE_ENDINGS as readonly string[]).includes(value);
}

function normalizeCursor(value: CursorState | undefined): TabCursor {
  const anchor =
    typeof value?.anchor === 'number' && Number.isFinite(value.anchor)
      ? Math.max(0, Math.trunc(value.anchor))
      : 0;
  const head =
    typeof value?.head === 'number' && Number.isFinite(value.head)
      ? Math.max(0, Math.trunc(value.head))
      : anchor;
  return { anchor, head };
}

function normalizeScroll(value: ScrollState | undefined): TabScroll {
  const top =
    typeof value?.top === 'number' && Number.isFinite(value.top) ? Math.max(0, value.top) : 0;
  const left =
    typeof value?.left === 'number' && Number.isFinite(value.left) ? Math.max(0, value.left) : 0;
  return { top, left };
}

function blankRestoredSession(): RestoredSession {
  const initial = createUntitledTab(1);
  return {
    tabs: [initial],
    activeTabId: initial.id,
    nextTabNumber: 2,
    zoom: {},
    notices: [],
  };
}

function nextNumberFor(tabs: Tab[], stored: number | undefined): number {
  const parsed = typeof stored === 'number' && Number.isFinite(stored) ? Math.trunc(stored) : 2;
  let maxSuffix = 1;
  for (const tab of tabs) {
    const match = /^tab-(\d+)$/.exec(tab.id);
    if (match) maxSuffix = Math.max(maxSuffix, Number(match[1]));
  }
  return Math.max(2, parsed, maxSuffix + 1);
}

function buildTab(
  raw: SessionTab,
  fields: {
    text: string;
    baselineText: string | null;
    encoding: TextEncoding;
    lineEnding: LineEnding;
    savedEncoding: TextEncoding;
    savedLineEnding: LineEnding;
    contentDirty: boolean;
    savedFingerprint: FileFingerprint | null;
    conflict: boolean;
    fileMissing: boolean;
  },
): Tab {
  const dirty = computeTabDirty(fields);
  const rawCursor = normalizeCursor(raw.cursor);
  const maxCursor = fields.text.length;
  const cursor = {
    anchor: Math.min(rawCursor.anchor, maxCursor),
    head: Math.min(rawCursor.head, maxCursor),
  };
  return {
    id: raw.id,
    title: raw.title || (raw.path ? fileTitleFromPath(raw.path) : 'Sin título'),
    dirty,
    path: raw.path,
    encoding: fields.encoding,
    lineEnding: fields.lineEnding,
    savedEncoding: fields.savedEncoding,
    savedLineEnding: fields.savedLineEnding,
    contentDirty: fields.contentDirty,
    documentText: fields.text,
    loadRevision: 1,
    baselineText: fields.baselineText,
    savedFingerprint: fields.savedFingerprint,
    conflict: fields.conflict,
    fileMissing: fields.fileMissing,
    cursor,
    scroll: normalizeScroll(raw.scroll),
    previewOpen: isMarkdownPath(raw.path) ? Boolean(raw.previewOpen) : false,
  };
}

export async function restoreSession(
  bundle: SessionBundle,
  read: (path: string) => Promise<RestoreDocument>,
): Promise<RestoredSession> {
  const session = bundle.session;
  if (!session || session.schemaVersion !== SCHEMA_VERSION || session.tabs.length === 0) {
    return blankRestoredSession();
  }

  const drafts = new Map(bundle.drafts.map((draft) => [draft.tabId, draft.text]));
  const tabs: Tab[] = [];
  const notices: string[] = [];
  const zoom: Record<string, number> = {};
  const seenIds = new Set<string>();

  for (const raw of session.tabs) {
    if (!raw || typeof raw.id !== 'string' || !raw.id || seenIds.has(raw.id)) continue;
    seenIds.add(raw.id);

    const encoding = isEncoding(raw.encoding) ? raw.encoding : DEFAULT_ENCODING;
    const lineEnding = isLineEnding(raw.lineEnding) ? raw.lineEnding : DEFAULT_LINE_ENDING;
    const savedEncoding = isEncoding(raw.savedEncoding) ? raw.savedEncoding : encoding;
    const savedLineEnding = isLineEnding(raw.savedLineEnding) ? raw.savedLineEnding : lineEnding;
    const draft = drafts.get(raw.id);
    const storedFingerprint = raw.savedFingerprint ?? null;
    const hadLocalChanges = Boolean(
      raw.dirty || raw.contentDirty || encoding !== savedEncoding || lineEnding !== savedLineEnding,
    );
    const title = raw.title || (raw.path ? fileTitleFromPath(raw.path) : 'Sin título');
    let tab: Tab;

    if (raw.path) {
      try {
        const disk = await read(raw.path);
        const diskFingerprint = disk.fingerprint ?? null;
        if (hadLocalChanges) {
          const conflict =
            storedFingerprint !== null &&
            diskFingerprint !== null &&
            !sameFingerprint(storedFingerprint, diskFingerprint);
          const text = draft ?? disk.text;
          const contentDirty = Boolean(raw.contentDirty || text !== disk.text);
          tab = buildTab(raw, {
            text,
            baselineText: disk.text,
            encoding,
            lineEnding,
            savedEncoding,
            savedLineEnding,
            contentDirty,
            savedFingerprint: storedFingerprint ?? diskFingerprint,
            conflict,
            fileMissing: false,
          });
          if (conflict) {
            notices.push(
              `«${title}» cambió fuera de SuperNotas. Se conserva el borrador; al guardar podrás sobrescribir o guardar como.`,
            );
          }
        } else {
          const changedExternally =
            storedFingerprint !== null &&
            diskFingerprint !== null &&
            !sameFingerprint(storedFingerprint, diskFingerprint);
          const text = changedExternally ? disk.text : (draft ?? disk.text);
          tab = buildTab(raw, {
            text,
            baselineText: disk.text,
            encoding: disk.encoding,
            lineEnding: disk.lineEnding,
            savedEncoding: disk.encoding,
            savedLineEnding: disk.lineEnding,
            contentDirty: false,
            savedFingerprint: diskFingerprint ?? storedFingerprint,
            conflict: false,
            fileMissing: false,
          });
        }
      } catch (error) {
        const text = draft ?? '';
        const missing = fileErrorCode(error) === 'notFound';
        tab = buildTab(raw, {
          text,
          baselineText: null,
          encoding,
          lineEnding,
          savedEncoding,
          savedLineEnding,
          contentDirty: Boolean(raw.contentDirty || (raw.dirty && text.length > 0)),
          savedFingerprint: storedFingerprint,
          conflict: false,
          fileMissing: true,
        });
        notices.push(
          missing
            ? `«${title}» ya no existe. Se conserva el texto; al guardar se pedirá un destino.`
            : `No se pudo leer «${title}»: ${fileErrorMessage(error)}. Se conserva el borrador.`,
        );
      }
    } else {
      const text = draft ?? '';
      tab = buildTab(raw, {
        text,
        baselineText: null,
        encoding,
        lineEnding,
        savedEncoding,
        savedLineEnding,
        contentDirty: Boolean(raw.contentDirty || text.length > 0),
        savedFingerprint: null,
        conflict: false,
        fileMissing: false,
      });
    }

    tabs.push(tab);
    zoom[tab.id] = clampZoom(
      typeof raw.zoom === 'number' && Number.isFinite(raw.zoom) ? raw.zoom : DEFAULT_ZOOM,
    );
  }

  if (tabs.length === 0) return blankRestoredSession();

  const activeTabId =
    typeof session.activeTabId === 'string' && tabs.some((tab) => tab.id === session.activeTabId)
      ? session.activeTabId
      : tabs[0].id;

  return {
    tabs,
    activeTabId,
    nextTabNumber: nextNumberFor(tabs, session.nextTabNumber),
    zoom,
    notices,
  };
}
