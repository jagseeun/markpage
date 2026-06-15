"use client";

import styled from "@emotion/styled";
import { X } from "lucide-react";

import type { BookmarkRecord } from "@/lib/client/local-bookmarks";
import { getCopy } from "@/lib/client/i18n";
import type { LanguageMode } from "@/lib/client/settings";

type BookmarksPanelProps = {
  open: boolean;
  language: LanguageMode;
  bookmarks: BookmarkRecord[];
  onOpen: (bookmark: BookmarkRecord) => void;
  onClose: () => void;
};

export function BookmarksPanel({ open, language, bookmarks, onOpen, onClose }: BookmarksPanelProps) {
  const text = getCopy(language);

  if (!open) {
    return null;
  }

  return (
    <Panel>
      <Header>
        <strong>{text.bookmarks}</strong>
        <button type="button" onClick={onClose} aria-label={text.closeBookmarks}>
          <X size={17} />
        </button>
      </Header>

      {bookmarks.length === 0 ? (
        <Empty>{text.noBookmarks}</Empty>
      ) : (
        <List className="scroll-surface">
          {bookmarks.map((bookmark) => (
            <BookmarkButton key={bookmark.id} type="button" onClick={() => onOpen(bookmark)}>
              <strong>{bookmark.docTitle}</strong>
              <span>
                {text.page} {bookmark.page} · {bookmark.pageTitle}
              </span>
            </BookmarkButton>
          ))}
        </List>
      )}
    </Panel>
  );
}

const Panel = styled.aside`
  position: fixed;
  z-index: 54;
  top: calc(var(--reader-topbar-height, 64px) + 0.75rem);
  left: 0.85rem;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  width: min(340px, calc(100vw - 1.5rem));
  max-height: min(68vh, 620px);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  color: var(--text);
  padding: 0.75rem;
  box-shadow: 0 18px 52px rgba(15, 23, 42, 0.16);
  backdrop-filter: blur(16px);
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.65rem;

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

const List = styled.div`
  display: grid;
  gap: 0.55rem;
  min-height: 0;
  overflow-y: auto;
`;

const BookmarkButton = styled.button`
  display: grid;
  gap: 0.25rem;
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--app-bg);
  color: var(--text);
  padding: 0.7rem;
  text-align: left;
  cursor: pointer;

  strong,
  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  span {
    color: var(--muted);
    font-size: 0.82rem;
  }
`;

const Empty = styled.div`
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: var(--muted);
  padding: 1rem;
`;
