"use client";

import styled from "@emotion/styled";
import { X } from "lucide-react";
import { useEffect, useState } from "react";

import { getCopy } from "@/lib/client/i18n";
import type { LanguageMode } from "@/lib/client/settings";

type DocumentMetaDialogProps = {
  open: boolean;
  language: LanguageMode;
  title: string;
  groupName?: string;
  onClose: () => void;
  onSave: (updates: { displayTitle: string; groupName: string }) => void;
};

export function DocumentMetaDialog({ open, language, title, groupName, onClose, onSave }: DocumentMetaDialogProps) {
  const text = getCopy(language);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftGroup, setDraftGroup] = useState(groupName || text.defaultGroup);

  useEffect(() => {
    if (open) {
      setDraftTitle(title);
      setDraftGroup(groupName || text.defaultGroup);
    }
  }, [groupName, open, text.defaultGroup, title]);

  if (!open) {
    return null;
  }

  return (
    <Overlay onMouseDown={onClose}>
      <Dialog onMouseDown={(event) => event.stopPropagation()}>
        <DialogHeader>
          <strong>{text.editDocument}</strong>
          <button type="button" onClick={onClose} aria-label={text.closeDocumentEditor}>
            <X size={18} />
          </button>
        </DialogHeader>

        <Fields>
          <label>
            <span>{text.displayTitle}</span>
            <input value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} />
          </label>
          <label>
            <span>{text.groupName}</span>
            <input value={draftGroup} onChange={(event) => setDraftGroup(event.target.value)} />
          </label>
        </Fields>

        <Actions>
          <button type="button" onClick={onClose}>
            {text.cancel}
          </button>
          <button
            type="button"
            onClick={() =>
              onSave({
                displayTitle: draftTitle,
                groupName: draftGroup
              })
            }
          >
            {text.save}
          </button>
        </Actions>
      </Dialog>
    </Overlay>
  );
}

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 70;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.28);
  padding: 1rem;
`;

const Dialog = styled.div`
  display: grid;
  gap: 1rem;
  width: min(420px, 100%);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  padding: 1rem;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.22);
`;

const DialogHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;

  button {
    display: inline-grid;
    width: 34px;
    height: 34px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    cursor: pointer;
  }
`;

const Fields = styled.div`
  display: grid;
  gap: 0.8rem;

  label {
    display: grid;
    gap: 0.35rem;
  }

  span {
    color: var(--muted);
    font-size: 0.84rem;
    font-weight: 700;
  }

  input {
    height: 42px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    padding: 0 0.75rem;
    outline: none;
  }

  input:focus {
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
`;

const Actions = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;

  button {
    min-height: 38px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    padding: 0 0.9rem;
    cursor: pointer;
  }

  button:last-of-type {
    border-color: var(--accent);
    background: var(--accent);
    color: white;
    font-weight: 800;
  }
`;
