const GLOBAL_NOTE_KEY = "markpage:global-note";
const DOC_NOTE_PREFIX = "markpage:doc-note:";
const GLOBAL_STICKY_NOTES_KEY = "markpage:sticky-notes:global";
const DOC_STICKY_NOTES_PREFIX = "markpage:sticky-notes:doc:";

export type NoteScope = "global" | "document";

export type StickyNoteSize = "small" | "medium" | "large";

export type StickyNoteRecord = {
  id: string;
  text: string;
  size: StickyNoteSize;
  opacity: number;
  createdAt: string;
  updatedAt: string;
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

export function createStickyNote(text = ""): StickyNoteRecord {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    text,
    size: "medium",
    opacity: 0.92,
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
  return {
    id: note.id || crypto.randomUUID(),
    text: note.text ?? "",
    size: note.size === "small" || note.size === "large" ? note.size : "medium",
    opacity: Math.min(Math.max(opacity, 0.45), 1),
    createdAt: note.createdAt || new Date().toISOString(),
    updatedAt: note.updatedAt || new Date().toISOString()
  };
}
