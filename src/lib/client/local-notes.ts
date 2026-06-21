const GLOBAL_NOTE_KEY = "markpage:global-note";
const DOC_NOTE_PREFIX = "markpage:doc-note:";
const GLOBAL_STICKY_NOTES_KEY = "markpage:sticky-notes:global";
const DOC_STICKY_NOTES_PREFIX = "markpage:sticky-notes:doc:";

export type NoteScope = "global" | "document";

export type StickyNoteSize = "small" | "medium" | "large";

export type StickyNoteRecord = {
  id: string;
  title: string;
  text: string;
  size: StickyNoteSize;
  opacity: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  startPage?: number;
  endPage?: number;
  createdAt: string;
  updatedAt: string;
};

type CreateStickyNoteOptions = {
  title?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  startPage?: number;
  endPage?: number;
};

export function loadGlobalNote() {
  return window.localStorage.getItem(GLOBAL_NOTE_KEY) ?? "";
}

export function saveGlobalNote(note: string) {
  window.localStorage.setItem(GLOBAL_NOTE_KEY, note);
}

export function loadDocumentNote(hash: string) {
  return window.localStorage.getItem(`${DOC_NOTE_PREFIX}${hash}`) ?? "";
}

export function saveDocumentNote(hash: string, note: string) {
  window.localStorage.setItem(`${DOC_NOTE_PREFIX}${hash}`, note);
}

export function clearDocumentNotes(hash: string) {
  window.localStorage.removeItem(`${DOC_NOTE_PREFIX}${hash}`);
  window.localStorage.removeItem(`${DOC_STICKY_NOTES_PREFIX}${hash}`);
}

export function loadStickyNotes(scope: NoteScope, hash?: string): StickyNoteRecord[] {
  const key = stickyKey(scope, hash);
  if (!key) {
    return [];
  }

  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "[]") as StickyNoteRecord[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizeStickyNote);
    }
  } catch {
    return [];
  }

  const legacyNote = scope === "global" ? loadGlobalNote() : hash ? loadDocumentNote(hash) : "";
  return legacyNote.trim() ? [createStickyNote(legacyNote)] : [];
}

export function saveStickyNotes(scope: NoteScope, notes: StickyNoteRecord[], hash?: string) {
  const key = stickyKey(scope, hash);
  if (!key) {
    return;
  }

  window.localStorage.setItem(key, JSON.stringify(notes.map(normalizeStickyNote)));
}

export function createStickyNote(text = "", options: CreateStickyNoteOptions = {}): StickyNoteRecord {
  const now = new Date().toISOString();
  const startPage = normalizePage(options.startPage);
  const endPage = normalizePage(options.endPage) ?? startPage;
  return {
    id: crypto.randomUUID(),
    title: options.title ?? "",
    text,
    size: "medium",
    opacity: 0.92,
    x: normalizePosition(options.x),
    y: normalizePosition(options.y),
    width: normalizeDimension(options.width),
    height: normalizeDimension(options.height),
    startPage,
    endPage,
    createdAt: now,
    updatedAt: now
  };
}

function stickyKey(scope: NoteScope, hash?: string) {
  if (scope === "global") {
    return GLOBAL_STICKY_NOTES_KEY;
  }

  return hash ? `${DOC_STICKY_NOTES_PREFIX}${hash}` : undefined;
}

function normalizeStickyNote(note: StickyNoteRecord): StickyNoteRecord {
  const opacity = Number.isFinite(note.opacity) ? note.opacity : 0.92;
  const startPage = normalizePage(note.startPage);
  const endPage = normalizePage(note.endPage) ?? startPage;
  return {
    id: note.id || crypto.randomUUID(),
    title: note.title ?? "",
    text: note.text ?? "",
    size: note.size === "small" || note.size === "large" ? note.size : "medium",
    opacity: Math.min(Math.max(opacity, 0.45), 1),
    x: normalizePosition(note.x),
    y: normalizePosition(note.y),
    width: normalizeDimension(note.width),
    height: normalizeDimension(note.height),
    startPage,
    endPage: startPage && endPage ? Math.max(startPage, endPage) : endPage,
    createdAt: note.createdAt || new Date().toISOString(),
    updatedAt: note.updatedAt || new Date().toISOString()
  };
}

function normalizePage(page: unknown) {
  const next = Number(page);
  if (!Number.isFinite(next) || next < 1) {
    return undefined;
  }

  return Math.round(next);
}

function normalizePosition(value: unknown) {
  const next = Number(value);
  if (!Number.isFinite(next)) {
    return undefined;
  }

  return Math.round(next);
}

function normalizeDimension(value: unknown) {
  const next = Number(value);
  if (!Number.isFinite(next) || next < 1) {
    return undefined;
  }

  return Math.round(next);
}
