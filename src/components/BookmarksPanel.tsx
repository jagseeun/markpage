"use client";

import styled from "@emotion/styled";
import { X } from "lucide-react";

import { getCopy } from "@/lib/client/i18n";
import type { BookmarkRecord } from "@/lib/client/local-bookmarks";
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
  const panelText = getBookmarksCopy(language);

  if (!open) {
    return null;
  }

  return (
    <Panel>
      <Header>
        <div>
          <strong>{panelText.title}</strong>
          <span>
            {bookmarks.length}
            {panelText.countSuffix}
          </span>
        </div>
        <button type="button" onClick={onClose} aria-label={text.closeBookmarks}>
          <X size={17} />
        </button>
      </Header>

      {bookmarks.length === 0 ? (
        <Empty>{panelText.empty}</Empty>
      ) : (
        <List className="scroll-surface">
          {bookmarks.map((bookmark) => (
            <BookmarkButton key={bookmark.id} type="button" onClick={() => onOpen(bookmark)}>
              <PageBadge>
                {text.page} {bookmark.page}
              </PageBadge>
              <BookmarkText>
                <strong>{bookmark.pageTitle}</strong>
                <span>{bookmark.docTitle}</span>
              </BookmarkText>
            </BookmarkButton>
          ))}
        </List>
      )}
    </Panel>
  );
}

function getBookmarksCopy(language: LanguageMode) {
  if (language === "en") {
    return {
      title: "Bookmarked screens",
      countSuffix: " saved",
      empty: "No bookmarked screens yet."
    };
  }

  return {
    title: "\uc990\uaca8\ucc3e\uae30\ud55c \ud654\uba74",
    countSuffix: "\uac1c \uc800\uc7a5\ub428",
    empty: "\uc544\uc9c1 \uc990\uaca8\ucc3e\uae30\ud55c \ud654\uba74\uc774 \uc5c6\uc5b4\uc694."
  };
}

const Panel = styled.aside`
  position: fixed;
  z-index: 54;
  top: calc(var(--reader-topbar-height, 64px) + 0.75rem);
  left: 0.85rem;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  width: min(360px, calc(100vw - 1.5rem));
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
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.65rem;

  > div {
    min-width: 0;
  }

  strong,
  span {
    display: block;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  span {
    margin-top: 0.16rem;
    color: var(--muted);
    font-size: 0.78rem;
  }

  button {
    display: inline-grid;
    flex: 0 0 auto;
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
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 0.6rem;
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--app-bg);
  color: var(--text);
  padding: 0.7rem;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: color-mix(in srgb, var(--accent) 40%, var(--line));
    background: var(--accent-soft);
  }
`;

const PageBadge = styled.span`
  display: inline-grid;
  min-width: 56px;
  min-height: 28px;
  place-items: center;
  border: 1px solid color-mix(in srgb, var(--accent) 38%, var(--line));
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  padding: 0 0.45rem;
  font-size: 0.74rem;
  font-weight: 850;
  white-space: nowrap;
`;

const BookmarkText = styled.div`
  display: grid;
  gap: 0.2rem;
  min-width: 0;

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
