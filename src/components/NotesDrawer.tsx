"use client";

import styled from "@emotion/styled";
import { Edit3, GripHorizontal, Maximize2, Plus, Save, Trash2, X } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

import { getCopy } from "@/lib/client/i18n";
import {
  createStickyNote,
  loadStickyNotes,
  saveStickyNotes,
  type NoteScope,
  type StickyNoteRecord,
  type StickyNoteSize
} from "@/lib/client/local-notes";
import type { LanguageMode } from "@/lib/client/settings";

type NotesDrawerProps = {
  open: boolean;
  language: LanguageMode;
  documentHash?: string;
  documentTitle?: string;
  currentPage?: number;
  totalPages?: number;
  focusNoteId?: string;
  focusNoteTick?: number;
  onClose: () => void;
};

const sizeLabels: Record<StickyNoteSize, string> = {
  small: "S",
  medium: "M",
  large: "L"
};

const NOTE_EDGE_PADDING = 12;
const NOTE_MIN_WIDTH = 240;
const NOTE_MIN_HEIGHT = 220;
const NOTE_RESIZE_STEP = 24;

function getNoteCopy(language: LanguageMode) {
  if (language === "en") {
    return {
      menu: "Note menu",
      currentPageNote: "Current page note",
      newNote: "New note",
      noteTitle: "Note title",
      titlePlaceholder: "Title",
      pageRange: "Page range",
      from: "From",
      to: "To",
      saved: "Saved",
      noteCount: "notes",
      open: "Open",
      closeNote: "Close note window",
      resizeNote: "Resize note window",
      deleteConfirm: "Delete this note?"
    };
  }

  return {
    menu: "\uba54\ubaa8 \uba54\ub274",
    currentPageNote: "\ud604\uc7ac \ud398\uc774\uc9c0 \uba54\ubaa8",
    newNote: "\uc0c8 \uba54\ubaa8",
    noteTitle: "\uba54\ubaa8 \uc81c\ubaa9",
    titlePlaceholder: "\uc81c\ubaa9",
    pageRange: "\ud398\uc774\uc9c0 \ubc94\uc704",
    from: "\uc2dc\uc791",
    to: "\ub05d",
    saved: "\uc800\uc7a5\ub428",
    noteCount: "\uac1c",
    open: "\uc5f4\uae30",
    closeNote: "\uba54\ubaa8 \ucc3d \ub2eb\uae30",
    resizeNote: "\uba54\ubaa8 \ucc3d \ud06c\uae30 \uc870\uc808",
    deleteConfirm: "\uc774 \uba54\ubaa8\ub97c \uc0ad\uc81c\ud560\uae4c\uc694?"
  };
}

function defaultNotePosition(index: number) {
  const x = 112 + (index % 5) * 32;
  const y = 116 + (index % 6) * 28;
  return clampNotePosition(x, y, noteWidth("medium"), noteHeight("medium"));
}

function clampNotePosition(x: number, y: number, width: number, height: number) {
  return {
    x: Math.min(
      Math.max(Math.round(x), NOTE_EDGE_PADDING),
      Math.max(NOTE_EDGE_PADDING, window.innerWidth - width - NOTE_EDGE_PADDING)
    ),
    y: Math.min(
      Math.max(Math.round(y), NOTE_EDGE_PADDING),
      Math.max(NOTE_EDGE_PADDING, window.innerHeight - height - NOTE_EDGE_PADDING)
    )
  };
}

function clampNoteDimensions(width: number, height: number) {
  const maxWidth = Math.max(NOTE_MIN_WIDTH, window.innerWidth - NOTE_EDGE_PADDING * 2);
  const maxHeight = Math.max(NOTE_MIN_HEIGHT, window.innerHeight - NOTE_EDGE_PADDING * 2);

  return {
    width: Math.min(Math.max(Math.round(width), NOTE_MIN_WIDTH), maxWidth),
    height: Math.min(Math.max(Math.round(height), NOTE_MIN_HEIGHT), maxHeight)
  };
}

function noteWidth(size: StickyNoteSize) {
  if (size === "small") {
    return 250;
  }
  if (size === "large") {
    return 380;
  }
  return 320;
}

function noteHeight(size: StickyNoteSize) {
  if (size === "small") {
    return 220;
  }
  if (size === "large") {
    return 390;
  }
  return 300;
}

function noteDimensions(note: Pick<StickyNoteRecord, "height" | "size" | "width">) {
  return clampNoteDimensions(note.width ?? noteWidth(note.size), note.height ?? noteHeight(note.size));
}

export function NotesDrawer({
  open,
  language,
  documentHash,
  documentTitle,
  currentPage = 1,
  totalPages = 1,
  focusNoteId,
  focusNoteTick,
  onClose
}: NotesDrawerProps) {
  const text = getCopy(language);
  const noteText = getNoteCopy(language);
  const dragRef = useRef<{ id: string; offsetX: number; offsetY: number; width: number; height: number } | null>(null);
  const resizeRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    x: number;
    y: number;
  } | null>(null);
  const [scope, setScope] = useState<NoteScope>("global");
  const [notes, setNotes] = useState<StickyNoteRecord[]>([]);
  const [openNoteIds, setOpenNoteIds] = useState<string[]>([]);
  const [menuVisible, setMenuVisible] = useState(true);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);
  const documentTabDisabled = !documentHash;
  const storageHash = scope === "document" ? documentHash : undefined;
  const subtitle = scope === "document" && documentTitle ? documentTitle : text.noteSavedLocally;

  useEffect(() => {
    if (!open) {
      return;
    }

    setMenuVisible(true);
    const nextScope = documentHash ? "document" : "global";
    setScope(nextScope);
    const loaded = loadStickyNotes(nextScope, documentHash);
    setNotes(loaded);
    setOpenNoteIds((current) => current.filter((id) => loaded.some((note) => note.id === id)));
  }, [documentHash, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const loaded = loadStickyNotes(scope, storageHash);
    setNotes(loaded);
    setOpenNoteIds((current) => current.filter((id) => loaded.some((note) => note.id === id)));
  }, [open, scope, storageHash]);

  useEffect(() => {
    if (!open || !focusNoteId) {
      return;
    }

    setOpenNoteIds((current) => [focusNoteId, ...current.filter((id) => id !== focusNoteId)]);
  }, [focusNoteId, focusNoteTick, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onPointerMove = (event: PointerEvent) => {
      const resize = resizeRef.current;
      if (resize) {
        const nextSize = clampNoteDimensions(
          resize.startWidth + event.clientX - resize.startX,
          resize.startHeight + event.clientY - resize.startY
        );
        const nextPosition = clampNotePosition(resize.x, resize.y, nextSize.width, nextSize.height);
        setNotes((current) => {
          const nextNotes = current.map((note) =>
            note.id === resize.id ? { ...note, ...nextSize, ...nextPosition, updatedAt: new Date().toISOString() } : note
          );
          saveStickyNotes(scope, nextNotes, storageHash);
          return nextNotes;
        });
        return;
      }

      const drag = dragRef.current;
      if (!drag) {
        return;
      }

      const next = clampNotePosition(event.clientX - drag.offsetX, event.clientY - drag.offsetY, drag.width, drag.height);
      setNotes((current) => {
        const nextNotes = current.map((note) => (note.id === drag.id ? { ...note, ...next } : note));
        saveStickyNotes(scope, nextNotes, storageHash);
        return nextNotes;
      });
    };

    const onPointerUp = () => {
      dragRef.current = null;
      resizeRef.current = null;
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [open, scope, storageHash]);

  const sortedNotes = useMemo(
    () => [...notes].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)),
    [notes]
  );
  const noteById = useMemo(() => new Map(notes.map((note) => [note.id, note])), [notes]);
  const openNotes = openNoteIds.map((id) => noteById.get(id)).filter((note): note is StickyNoteRecord => Boolean(note));

  const persist = (next: StickyNoteRecord[]) => {
    setNotes(next);
    saveStickyNotes(scope, next, storageHash);
  };

  const clampPage = (page: number) => Math.min(Math.max(Math.round(page), 1), Math.max(totalPages, 1));

  const addNote = (fromCurrentPage = false) => {
    const page = scope === "document" && fromCurrentPage ? clampPage(currentPage) : undefined;
    const position = defaultNotePosition(notes.length);
    const note = createStickyNote("", {
      x: position.x,
      y: position.y,
      width: noteWidth("medium"),
      height: noteHeight("medium"),
      startPage: page,
      endPage: page
    });
    persist([note, ...notes]);
    setOpenNoteIds((current) => [note.id, ...current.filter((id) => id !== note.id)]);
    setMenuVisible(false);
  };

  const updateNote = (id: string, updates: Partial<StickyNoteRecord>, touchUpdatedAt = true) => {
    setNotes((current) => {
      const next = current.map((note) =>
        note.id === id
          ? {
              ...note,
              ...updates,
              updatedAt: touchUpdatedAt ? new Date().toISOString() : note.updatedAt
            }
          : note
      );
      saveStickyNotes(scope, next, storageHash);
      return next;
    });
  };

  const removeNote = (id: string) => {
    if (!window.confirm(noteText.deleteConfirm)) {
      return;
    }

    const next = notes.filter((note) => note.id !== id);
    persist(next);
    setOpenNoteIds((current) => current.filter((noteId) => noteId !== id));
  };

  const openNote = (id: string) => {
    setOpenNoteIds((current) => [id, ...current.filter((noteId) => noteId !== id)]);
  };

  const closeNote = (id: string) => {
    setOpenNoteIds((current) => current.filter((noteId) => noteId !== id));
  };

  const closeMenuPanel = () => {
    if (openNoteIds.length === 0) {
      onClose();
      return;
    }

    setMenuVisible(false);
  };

  const saveNote = (note: StickyNoteRecord) => {
    const startPage = note.startPage ?? clampPage(currentPage);
    updateNote(note.id, scope === "document" ? { startPage, endPage: Math.max(startPage, clampPage(currentPage)) } : {});
    setSavedNoteId(note.id);
    window.setTimeout(() => {
      setSavedNoteId((current) => (current === note.id ? null : current));
    }, 1200);
  };

  const startNoteDrag = (event: ReactPointerEvent<HTMLElement>, note: StickyNoteRecord) => {
    const target = event.target as HTMLElement;
    if (target.closest("button, input, textarea, select, [data-note-resize-handle]")) {
      return;
    }

    const rect = event.currentTarget.closest("article")?.getBoundingClientRect();
    if (!rect) {
      return;
    }

    const dimensions = noteDimensions(note);
    openNote(note.id);
    dragRef.current = {
      id: note.id,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: dimensions.width,
      height: dimensions.height
    };
  };

  const startNoteResize = (
    event: ReactPointerEvent<HTMLElement>,
    note: StickyNoteRecord,
    position: { x: number; y: number },
    dimensions: { width: number; height: number }
  ) => {
    event.preventDefault();
    event.stopPropagation();
    openNote(note.id);
    resizeRef.current = {
      id: note.id,
      startX: event.clientX,
      startY: event.clientY,
      startWidth: dimensions.width,
      startHeight: dimensions.height,
      x: position.x,
      y: position.y
    };
  };

  const resizeNoteFromKeyboard = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    note: StickyNoteRecord,
    position: { x: number; y: number }
  ) => {
    const dimensions = noteDimensions(note);
    const step = event.shiftKey ? NOTE_RESIZE_STEP * 2 : NOTE_RESIZE_STEP;
    const delta =
      event.key === "ArrowRight"
        ? { width: step, height: 0 }
        : event.key === "ArrowLeft"
          ? { width: -step, height: 0 }
          : event.key === "ArrowDown"
            ? { width: 0, height: step }
            : event.key === "ArrowUp"
              ? { width: 0, height: -step }
              : null;

    if (!delta) {
      return;
    }

    event.preventDefault();
    const nextSize = clampNoteDimensions(dimensions.width + delta.width, dimensions.height + delta.height);
    const nextPosition = clampNotePosition(position.x, position.y, nextSize.width, nextSize.height);
    updateNote(note.id, { ...nextSize, ...nextPosition });
  };

  if (!open) {
    return null;
  }

  return (
    <>
      {menuVisible ? (
        <NoteMenuPanel aria-label={text.notes}>
        <BoardHeader>
          <div>
            <strong>{text.notes}</strong>
            <span>{subtitle}</span>
          </div>
          <HeaderActions>
            <button type="button" onClick={() => addNote(scope === "document")} aria-label={text.addNote}>
              <Plus size={17} />
            </button>
            <button type="button" onClick={closeMenuPanel} aria-label={text.closeNotes}>
              <X size={17} />
            </button>
          </HeaderActions>
        </BoardHeader>

        <Tabs>
          <button type="button" data-active={scope === "global"} onClick={() => setScope("global")}>
            {text.globalNote}
          </button>
          <button
            type="button"
            data-active={scope === "document"}
            disabled={documentTabDisabled}
            onClick={() => setScope("document")}
          >
            {text.documentNote}
          </button>
        </Tabs>

        <MenuFooter>
          <span>
            {noteText.menu} · {sortedNotes.length}
            {language === "ko" ? noteText.noteCount : ` ${noteText.noteCount}`}
          </span>
          <button type="button" onClick={() => addNote(scope === "document")} disabled={scope === "document" && documentTabDisabled}>
            <Plus size={15} />
            <span>{scope === "document" ? noteText.currentPageNote : noteText.newNote}</span>
          </button>
        </MenuFooter>

        {scope === "document" && documentTabDisabled ? (
          <EmptyNote>{text.noDocumentNote}</EmptyNote>
        ) : sortedNotes.length === 0 ? (
          <EmptyNote>
            <span>{text.noNotes}</span>
            <button type="button" onClick={() => addNote(scope === "document")}>
              {text.addNote}
            </button>
          </EmptyNote>
        ) : (
          <NoteList className="scroll-surface">
            {sortedNotes.map((note) => (
              <NoteListItem key={note.id} type="button" onClick={() => openNote(note.id)} data-open={openNoteIds.includes(note.id)}>
                <Edit3 size={14} />
                <span>{note.title.trim() || note.text.trim() || text.untitled}</span>
                {scope === "document" && note.startPage ? (
                  <small>
                    {note.startPage}
                    {note.endPage && note.endPage !== note.startPage ? `-${note.endPage}` : ""}
                  </small>
                ) : null}
              </NoteListItem>
            ))}
          </NoteList>
        )}
        </NoteMenuPanel>
      ) : null}
      {!menuVisible && openNotes.length > 0 ? (
        <MenuReopenButton type="button" onClick={() => setMenuVisible(true)} aria-label={text.openNotes} title={text.openNotes}>
          <Plus size={17} />
        </MenuReopenButton>
      ) : null}

      {openNotes.map((note, index) => {
        const fallback = defaultNotePosition(index);
        const dimensions = noteDimensions(note);
        const position = clampNotePosition(note.x ?? fallback.x, note.y ?? fallback.y, dimensions.width, dimensions.height);

        return (
          <FloatingNote
            key={note.id}
            data-size={note.size}
            onPointerDown={() => openNote(note.id)}
            style={{
              left: position.x,
              top: position.y,
              width: dimensions.width,
              height: dimensions.height,
              opacity: note.opacity,
              zIndex: 70 + openNotes.length - index
            }}
          >
            <FloatingNoteHeader>
              <input
                value={note.title}
                aria-label={noteText.noteTitle}
                placeholder={noteText.titlePlaceholder}
                onChange={(event) => updateNote(note.id, { title: event.target.value })}
              />
              <button type="button" onClick={() => closeNote(note.id)} aria-label={noteText.closeNote}>
                <X size={15} />
              </button>
            </FloatingNoteHeader>
            <NoteDragHandle onPointerDown={(event) => startNoteDrag(event, note)} aria-hidden="true">
              <GripHorizontal size={17} />
            </NoteDragHandle>

            <NoteToolbar>
              <SizePicker aria-label={text.noteSize}>
                {(Object.keys(sizeLabels) as StickyNoteSize[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    data-active={note.size === size}
                    onClick={() => updateNote(note.id, { size, width: noteWidth(size), height: noteHeight(size) })}
                  >
                    {sizeLabels[size]}
                  </button>
                ))}
              </SizePicker>
              <OpacityControl>
                <span>{Math.round(note.opacity * 100)}%</span>
                <input
                  type="range"
                  min={45}
                  max={100}
                  value={Math.round(note.opacity * 100)}
                  aria-label={text.noteOpacity}
                  onChange={(event) => updateNote(note.id, { opacity: Number(event.target.value) / 100 })}
                />
              </OpacityControl>
              <IconButton type="button" onClick={() => removeNote(note.id)} aria-label={text.deleteNote}>
                <Trash2 size={15} />
              </IconButton>
            </NoteToolbar>

            {scope === "document" ? (
              <PageRange>
                <span>{noteText.pageRange}</span>
                <label>
                  <span>{noteText.from}</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(totalPages, 1)}
                    value={note.startPage ?? currentPage}
                    onChange={(event) => {
                      const startPage = clampPage(Number(event.target.value));
                      updateNote(note.id, {
                        startPage,
                        endPage: Math.max(startPage, note.endPage ?? startPage)
                      });
                    }}
                  />
                </label>
                <label>
                  <span>{noteText.to}</span>
                  <input
                    type="number"
                    min={note.startPage ?? 1}
                    max={Math.max(totalPages, 1)}
                    value={note.endPage ?? note.startPage ?? currentPage}
                    onChange={(event) => {
                      const startPage = note.startPage ?? currentPage;
                      updateNote(note.id, {
                        startPage,
                        endPage: Math.max(startPage, clampPage(Number(event.target.value)))
                      });
                    }}
                  />
                </label>
              </PageRange>
            ) : null}

            <textarea
              value={note.text}
              autoFocus={index === 0 && !note.title.trim() && !note.text.trim()}
              placeholder={text.notePlaceholder}
              onChange={(event) => updateNote(note.id, { text: event.target.value })}
            />
            <NoteFooter>
              <span>{savedNoteId === note.id ? noteText.saved : text.noteSavedLocally}</span>
              <button type="button" onClick={() => saveNote(note)}>
                <Save size={14} />
                <span>{text.save}</span>
              </button>
            </NoteFooter>
            <ResizeHandle
              type="button"
              data-note-resize-handle="true"
              aria-label={noteText.resizeNote}
              title={noteText.resizeNote}
              onPointerDown={(event) => startNoteResize(event, note, position, dimensions)}
              onKeyDown={(event) => resizeNoteFromKeyboard(event, note, position)}
            >
              <Maximize2 size={13} />
            </ResizeHandle>
          </FloatingNote>
        );
      })}
    </>
  );
}

const NoteMenuPanel = styled.aside`
  position: fixed;
  z-index: 62;
  top: calc(var(--reader-topbar-height, 64px) + 0.75rem);
  right: 0.85rem;
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr);
  width: min(292px, calc(100vw - 1.5rem));
  max-height: min(48vh, 420px);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  color: var(--text);
  padding: 0.7rem;
  box-shadow: 0 18px 52px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(16px);
`;

const BoardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.6rem;

  strong,
  span {
    display: block;
  }

  > div {
    min-width: 0;
  }

  strong,
  span {
    overflow-wrap: anywhere;
  }

  span {
    margin-top: 0.18rem;
    color: var(--muted);
    font-size: 0.78rem;
    line-height: 1.35;
  }
`;

const HeaderActions = styled.div`
  display: flex;
  gap: 0.35rem;

  button {
    display: inline-grid;
    width: 31px;
    height: 31px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    cursor: pointer;
  }
`;

const MenuReopenButton = styled.button`
  position: fixed;
  z-index: 61;
  top: calc(var(--reader-topbar-height, 64px) + 0.75rem);
  right: 0.85rem;
  display: inline-grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 90%, transparent);
  color: var(--text);
  box-shadow: 0 14px 38px rgba(15, 23, 42, 0.16);
  cursor: pointer;
  backdrop-filter: blur(14px);
`;

const Tabs = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-bottom: 0.55rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;

  button {
    min-height: 32px;
    border: 0;
    border-right: 1px solid var(--line);
    background: var(--app-bg);
    color: var(--muted);
    cursor: pointer;
    font-size: 0.8rem;
  }

  button:last-of-type {
    border-right: 0;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  button[data-active="true"] {
    background: var(--accent);
    color: white;
    font-weight: 800;
  }
`;

const MenuFooter = styled.div`
  display: grid;
  gap: 0.45rem;
  margin-bottom: 0.55rem;

  > span {
    min-width: 0;
    color: var(--muted);
    font-size: 0.77rem;
    font-weight: 800;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-height: 32px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--accent);
    color: white;
    padding: 0 0.65rem;
    cursor: pointer;
    font-size: 0.78rem;
    font-weight: 800;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }
`;

const NoteList = styled.div`
  display: grid;
  min-height: 0;
  gap: 0.38rem;
  overflow-y: auto;
  padding-right: 0.1rem;
`;

const NoteListItem = styled.button`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.42rem;
  min-height: 34px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 74%, transparent);
  color: var(--text);
  padding: 0 0.5rem;
  cursor: pointer;
  text-align: left;

  &[data-open="true"] {
    border-color: color-mix(in srgb, var(--accent) 52%, var(--line));
    background: var(--accent-soft);
  }

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.82rem;
    font-weight: 750;
  }

  small {
    color: var(--muted);
    font-size: 0.72rem;
  }
`;

const FloatingNote = styled.article`
  position: fixed;
  display: grid;
  grid-template-rows: auto auto auto auto minmax(0, 1fr) auto;
  width: 320px;
  height: 300px;
  min-width: ${NOTE_MIN_WIDTH}px;
  min-height: ${NOTE_MIN_HEIGHT}px;
  max-width: calc(100vw - ${NOTE_EDGE_PADDING * 2}px);
  max-height: calc(100vh - ${NOTE_EDGE_PADDING * 2}px);
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent-soft) 76%, var(--panel));
  color: var(--text);
  box-shadow: 0 18px 52px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(10px);

  &[data-size="small"] {
    width: 250px;
    height: 220px;
  }

  &[data-size="large"] {
    width: min(380px, calc(100vw - 1.5rem));
    height: 390px;
  }

  textarea {
    grid-row: 5;
    width: 100%;
    min-height: 0;
    resize: none;
    overflow: auto;
    border: 0;
    background: transparent;
    color: var(--text);
    padding: 0.72rem;
    font: inherit;
    font-size: 0.93rem;
    line-height: 1.52;
    outline: none;
  }
`;

const FloatingNoteHeader = styled.header`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.4rem;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 68%, transparent);
  padding: 0.42rem;

  input {
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    outline: none;
    font-weight: 850;
  }

  input::placeholder {
    color: color-mix(in srgb, var(--muted) 76%, transparent);
  }

  button {
    display: inline-grid;
    width: 28px;
    height: 28px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: color-mix(in srgb, var(--panel) 64%, transparent);
    color: var(--muted);
    cursor: pointer;
  }
`;

const NoteDragHandle = styled.div`
  display: grid;
  height: 20px;
  place-items: center;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 58%, transparent);
  color: var(--muted);
  cursor: grab;
  user-select: none;
  touch-action: none;

  &:active {
    cursor: grabbing;
  }
`;

const NoteToolbar = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.45rem;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 62%, transparent);
  padding: 0.4rem;
`;

const SizePicker = styled.div`
  display: flex;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 8px;

  button {
    width: 25px;
    height: 25px;
    border: 0;
    border-right: 1px solid var(--line);
    background: transparent;
    color: var(--muted);
    cursor: pointer;
    font-size: 0.72rem;
    font-weight: 800;
  }

  button:last-of-type {
    border-right: 0;
  }

  button[data-active="true"] {
    background: var(--accent);
    color: white;
  }
`;

const OpacityControl = styled.label`
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  color: var(--muted);
  font-size: 0.74rem;

  input {
    min-width: 0;
    width: 100%;
    accent-color: var(--accent);
  }
`;

const IconButton = styled.button`
  display: inline-grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
`;

const PageRange = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.4rem;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 62%, transparent);
  padding: 0.42rem 0.55rem;
  color: var(--muted);
  font-size: 0.73rem;

  > span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  label {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  input {
    width: 50px;
    min-width: 0;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: color-mix(in srgb, var(--panel) 78%, transparent);
    color: var(--text);
    padding: 0.18rem 0.3rem;
  }
`;

const NoteFooter = styled.div`
  grid-row: 6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  border-top: 1px solid color-mix(in srgb, var(--line) 62%, transparent);
  padding: 0.42rem 2.1rem 0.48rem 0.75rem;

  > span {
    min-width: 0;
    color: var(--muted);
    font-size: 0.73rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    min-height: 28px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: color-mix(in srgb, var(--panel) 76%, transparent);
    color: var(--text);
    padding: 0 0.55rem;
    cursor: pointer;
    font-size: 0.75rem;
    font-weight: 800;
  }
`;

const ResizeHandle = styled.button`
  position: absolute;
  right: 0.35rem;
  bottom: 0.34rem;
  display: inline-grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: color-mix(in srgb, var(--muted) 82%, transparent);
  cursor: nwse-resize;
  touch-action: none;

  &:hover,
  &:focus-visible {
    background: color-mix(in srgb, var(--panel) 76%, transparent);
    color: var(--text);
    outline: none;
  }
`;

const EmptyNote = styled.div`
  display: grid;
  gap: 0.65rem;
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: var(--muted);
  padding: 0.85rem;

  button {
    justify-self: start;
    min-height: 34px;
    border: 0;
    border-radius: 8px;
    background: var(--accent);
    color: white;
    padding: 0 0.75rem;
    cursor: pointer;
    font-weight: 800;
  }
`;
