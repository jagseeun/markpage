"use client";

import styled from "@emotion/styled";
import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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
  onClose: () => void;
};

const sizeLabels: Record<StickyNoteSize, string> = {
  small: "S",
  medium: "M",
  large: "L"
};

export function NotesDrawer({ open, language, documentHash, documentTitle, onClose }: NotesDrawerProps) {
  const text = getCopy(language);
  const [scope, setScope] = useState<NoteScope>("global");
  const [notes, setNotes] = useState<StickyNoteRecord[]>([]);
  const documentTabDisabled = !documentHash;
  const storageHash = scope === "document" ? documentHash : undefined;
  const subtitle = scope === "document" && documentTitle ? documentTitle : text.noteSavedLocally;

  useEffect(() => {
    if (!open) {
      return;
    }

    const nextScope = documentHash ? "document" : "global";
    setScope(nextScope);
    setNotes(loadStickyNotes(nextScope, documentHash));
  }, [documentHash, open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setNotes(loadStickyNotes(scope, storageHash));
  }, [open, scope, storageHash]);

  const sortedNotes = useMemo(
    () => [...notes].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)),
    [notes]
  );

  const persist = (next: StickyNoteRecord[]) => {
    setNotes(next);
    saveStickyNotes(scope, next, storageHash);
  };

  const addNote = () => {
    persist([createStickyNote(), ...notes]);
  };

  const updateNote = (id: string, updates: Partial<StickyNoteRecord>) => {
    persist(
      notes.map((note) =>
        note.id === id
          ? {
              ...note,
              ...updates,
              updatedAt: new Date().toISOString()
            }
          : note
      )
    );
  };

  const removeNote = (id: string) => {
    persist(notes.filter((note) => note.id !== id));
  };

  if (!open) {
    return null;
  }

  return (
    <StickyBoard aria-label={text.notes}>
      <BoardHeader>
        <div>
          <strong>{text.notes}</strong>
          <span>{subtitle}</span>
        </div>
        <HeaderActions>
          <button type="button" onClick={addNote} aria-label={text.addNote}>
            <Plus size={17} />
          </button>
          <button type="button" onClick={onClose} aria-label={text.closeNotes}>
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

      {scope === "document" && documentTabDisabled ? (
        <EmptyNote>{text.noDocumentNote}</EmptyNote>
      ) : sortedNotes.length === 0 ? (
        <EmptyNote>
          <span>{text.noNotes}</span>
          <button type="button" onClick={addNote}>
            {text.addNote}
          </button>
        </EmptyNote>
      ) : (
        <NoteGrid className="scroll-surface">
          {sortedNotes.map((note) => (
            <StickyNote key={note.id} data-size={note.size} style={{ opacity: note.opacity }}>
              <NoteToolbar>
                <SizePicker aria-label={text.noteSize}>
                  {(Object.keys(sizeLabels) as StickyNoteSize[]).map((size) => (
                    <button
                      key={size}
                      type="button"
                      data-active={note.size === size}
                      onClick={() => updateNote(note.id, { size })}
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
              <textarea
                value={note.text}
                placeholder={text.notePlaceholder}
                onChange={(event) => updateNote(note.id, { text: event.target.value })}
              />
            </StickyNote>
          ))}
        </NoteGrid>
      )}
    </StickyBoard>
  );
}

const StickyBoard = styled.aside`
  position: fixed;
  z-index: 55;
  top: calc(var(--reader-topbar-height, 64px) + 0.75rem);
  right: 0.85rem;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  width: min(390px, calc(100vw - 1.5rem));
  max-height: min(72vh, 680px);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  color: var(--text);
  padding: 0.75rem;
  box-shadow: 0 18px 52px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(16px);
`;

const BoardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.65rem;

  strong,
  span {
    display: block;
  }

  span {
    margin-top: 0.2rem;
    color: var(--muted);
    font-size: 0.8rem;
    line-height: 1.35;
  }
`;

const HeaderActions = styled.div`
  display: flex;
  gap: 0.35rem;

  button {
    display: inline-grid;
    width: 32px;
    height: 32px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    cursor: pointer;
  }
`;

const Tabs = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  margin-bottom: 0.65rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;

  button {
    min-height: 34px;
    border: 0;
    border-right: 1px solid var(--line);
    background: var(--app-bg);
    color: var(--muted);
    cursor: pointer;
    font-size: 0.82rem;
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

const NoteGrid = styled.div`
  display: grid;
  min-height: 0;
  gap: 0.7rem;
  overflow-y: auto;
  padding-right: 0.1rem;
`;

const StickyNote = styled.article`
  display: grid;
  grid-template-rows: auto 1fr;
  min-height: 154px;
  border: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent-soft) 66%, var(--panel));
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.1);

  &[data-size="small"] {
    min-height: 118px;
  }

  &[data-size="large"] {
    min-height: 230px;
  }

  textarea {
    min-height: 0;
    resize: vertical;
    border: 0;
    background: transparent;
    color: var(--text);
    padding: 0.75rem;
    line-height: 1.52;
    outline: none;
  }
`;

const NoteToolbar = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.45rem;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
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

const EmptyNote = styled.div`
  display: grid;
  gap: 0.65rem;
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: var(--muted);
  padding: 1rem;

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
