"use client";

import styled from "@emotion/styled";
import { FileSearch, Highlighter, ListTree, Search, StickyNote, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { loadStickyNotes, type StickyNoteRecord } from "@/lib/client/local-notes";
import type { LanguageMode } from "@/lib/client/settings";
import type { HighlightRecord } from "@/lib/highlights/types";
import type { MarkdownBlock, MarkdownPage } from "@/lib/markdown/types";

export type ReaderToolsTab = "outline" | "search" | "annotations";

type ReaderToolsDrawerProps = {
  open: boolean;
  activeTab: ReaderToolsTab;
  language: LanguageMode;
  blocks: MarkdownBlock[];
  pages: MarkdownPage[];
  currentPage: number;
  highlights: HighlightRecord[];
  documentHash?: string;
  onTabChange: (tab: ReaderToolsTab) => void;
  onPageSelect: (page: number) => void;
  onOpenNote: (noteId: string, page: number) => void;
  onClose: () => void;
};

type OutlineEntry = {
  id: string;
  title: string;
  depth: number;
  page: number;
};

type SearchResult = {
  id: string;
  page: number;
  title: string;
  snippet: string;
};

const tabs: ReaderToolsTab[] = ["outline", "search", "annotations"];
const highlightLabels: Record<string, string> = {
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  red: "Red"
};

export function ReaderToolsDrawer({
  open,
  activeTab,
  language,
  blocks,
  pages,
  currentPage,
  highlights,
  documentHash,
  onTabChange,
  onPageSelect,
  onOpenNote,
  onClose
}: ReaderToolsDrawerProps) {
  const text = getToolsCopy(language);
  const [query, setQuery] = useState("");
  const [notes, setNotes] = useState<StickyNoteRecord[]>([]);

  useEffect(() => {
    if (!open || !documentHash) {
      setNotes([]);
      return;
    }

    setNotes(loadStickyNotes("document", documentHash));
  }, [activeTab, documentHash, open]);

  const pageByBlockId = useMemo(() => {
    const map = new Map<string, number>();
    pages.forEach((page) => {
      page.blocks.forEach((block) => map.set(block.id, page.index));
    });
    return map;
  }, [pages]);

  const outline = useMemo<OutlineEntry[]>(
    () =>
      blocks
        .filter((block) => block.type === "heading" && (block.depth ?? 7) <= 3)
        .map((block) => ({
          id: block.id,
          title: block.text || block.raw.replace(/^#+\s*/, "") || text.untitled,
          depth: block.depth ?? 3,
          page: pageByBlockId.get(block.id) ?? 1
        })),
    [blocks, pageByBlockId, text.untitled]
  );

  const pageTextByPage = useMemo(() => {
    const map = new Map<number, string>();
    pages.forEach((page) => {
      map.set(page.index, page.blocks.map((block) => block.text || block.raw).join("\n"));
    });
    return map;
  }, [pages]);

  const searchResults = useMemo<SearchResult[]>(() => {
    const term = query.trim();
    if (!term) {
      return [];
    }

    const normalizedTerm = term.toLocaleLowerCase();
    return blocks
      .map((block) => {
        const haystack = block.text || block.raw;
        const index = haystack.toLocaleLowerCase().indexOf(normalizedTerm);
        if (index < 0) {
          return null;
        }

        const page = pageByBlockId.get(block.id) ?? 1;
        return {
          id: block.id,
          page,
          title: pages[page - 1]?.title || text.untitled,
          snippet: createSnippet(haystack, index, term.length)
        } satisfies SearchResult;
      })
      .filter(Boolean)
      .slice(0, 80) as SearchResult[];
  }, [blocks, pageByBlockId, pages, query, text.untitled]);

  const annotationHighlights = useMemo(
    () =>
      [...highlights]
        .sort((left, right) => left.page - right.page || (left.createdAt ?? "").localeCompare(right.createdAt ?? ""))
        .map((highlight) => {
          const pageText = pageTextByPage.get(highlight.page) ?? "";
          const start = Math.max(0, highlight.range.startOffset);
          const length = Math.max(1, highlight.range.endOffset - highlight.range.startOffset);
          return {
            ...highlight,
            title: pages[highlight.page - 1]?.title || text.untitled,
            snippet: pageText ? createSnippet(pageText, start, length) : pages[highlight.page - 1]?.title || text.untitled
          };
        }),
    [highlights, pageTextByPage, pages, text.untitled]
  );

  const sortedNotes = useMemo(
    () => [...notes].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)),
    [notes]
  );

  if (!open) {
    return null;
  }

  return (
    <Drawer data-reader-interactive="true" aria-label={text.title}>
      <Header>
        <div>
          <strong>{text.title}</strong>
          <span>{text.subtitle}</span>
        </div>
        <button type="button" onClick={onClose} aria-label={text.close}>
          <X size={17} />
        </button>
      </Header>

      <TabList>
        {tabs.map((tab) => (
          <button key={tab} type="button" data-active={activeTab === tab} onClick={() => onTabChange(tab)}>
            {tab === "outline" ? <ListTree size={15} /> : tab === "search" ? <Search size={15} /> : <Highlighter size={15} />}
            <span>{text.tabs[tab]}</span>
          </button>
        ))}
      </TabList>

      <Content className="scroll-surface">
        {activeTab === "outline" ? (
          outline.length === 0 ? (
            <Empty>{text.noOutline}</Empty>
          ) : (
            <OutlineList>
              {outline.map((entry) => (
                <OutlineButton
                  key={entry.id}
                  type="button"
                  $depth={entry.depth}
                  data-active={entry.page === currentPage}
                  onClick={() => onPageSelect(entry.page)}
                >
                  <span>{entry.title}</span>
                  <small>
                    {text.page} {entry.page}
                  </small>
                </OutlineButton>
              ))}
            </OutlineList>
          )
        ) : null}

        {activeTab === "search" ? (
          <SearchPane>
            <SearchBox>
              <FileSearch size={16} />
              <input
                value={query}
                autoFocus
                placeholder={text.searchPlaceholder}
                onChange={(event) => setQuery(event.target.value)}
              />
            </SearchBox>
            {!query.trim() ? <Empty>{text.searchHint}</Empty> : null}
            {query.trim() && searchResults.length === 0 ? <Empty>{text.noSearchResults}</Empty> : null}
            {searchResults.length > 0 ? (
              <ResultList>
                {searchResults.map((result) => (
                  <ResultButton key={result.id} type="button" onClick={() => onPageSelect(result.page)}>
                    <ResultMeta>
                      <strong>{result.title}</strong>
                      <span>
                        {text.page} {result.page}
                      </span>
                    </ResultMeta>
                    <Snippet text={result.snippet} query={query} />
                  </ResultButton>
                ))}
              </ResultList>
            ) : null}
          </SearchPane>
        ) : null}

        {activeTab === "annotations" ? (
          <AnnotationsPane>
            <SectionTitle>
              <Highlighter size={15} />
              <span>
                {text.highlights} ({annotationHighlights.length})
              </span>
            </SectionTitle>
            {annotationHighlights.length === 0 ? (
              <Empty>{text.noHighlights}</Empty>
            ) : (
              <ResultList>
                {annotationHighlights.map((highlight) => (
                  <AnnotationButton key={highlight.id} type="button" onClick={() => onPageSelect(highlight.page)}>
                    <ResultMeta>
                      <strong>{highlight.title}</strong>
                      <span>
                        {text.page} {highlight.page}
                      </span>
                    </ResultMeta>
                    <AnnotationLine>
                      <ColorDot $color={highlight.color} title={highlightLabels[highlight.color]} />
                      <span>{highlight.snippet}</span>
                    </AnnotationLine>
                  </AnnotationButton>
                ))}
              </ResultList>
            )}

            <SectionTitle>
              <StickyNote size={15} />
              <span>
                {text.notes} ({sortedNotes.length})
              </span>
            </SectionTitle>
            {sortedNotes.length === 0 ? (
              <Empty>{text.noNotes}</Empty>
            ) : (
              <ResultList>
                {sortedNotes.map((note) => {
                  const page = note.startPage ?? currentPage;
                  return (
                    <AnnotationButton key={note.id} type="button" onClick={() => onOpenNote(note.id, page)}>
                      <ResultMeta>
                        <strong>{note.title.trim() || note.text.trim() || text.untitled}</strong>
                        <span>{formatNoteRange(note, text.page)}</span>
                      </ResultMeta>
                      <NoteSnippet>{note.text.trim() || text.emptyNote}</NoteSnippet>
                    </AnnotationButton>
                  );
                })}
              </ResultList>
            )}
          </AnnotationsPane>
        ) : null}
      </Content>
    </Drawer>
  );
}

function getToolsCopy(language: LanguageMode) {
  if (language === "en") {
    return {
      title: "Document tools",
      subtitle: "Outline, search, and saved marks",
      close: "Close document tools",
      untitled: "Untitled",
      page: "Page",
      tabs: {
        outline: "Outline",
        search: "Search",
        annotations: "Marks"
      },
      noOutline: "No headings found.",
      searchPlaceholder: "Search in this document",
      searchHint: "Type a word or phrase to search.",
      noSearchResults: "No matches found.",
      highlights: "Highlights",
      notes: "Notes",
      noHighlights: "No highlights yet.",
      noNotes: "No document notes yet.",
      emptyNote: "Empty note"
    };
  }

  return {
    title: "\ubb38\uc11c \ub3c4\uad6c",
    subtitle: "\ubaa9\ucc28, \uac80\uc0c9, \ud45c\uc2dc\ud55c \ub0b4\uc6a9",
    close: "\ubb38\uc11c \ub3c4\uad6c \ub2eb\uae30",
    untitled: "\uc81c\ubaa9 \uc5c6\uc74c",
    page: "\ud398\uc774\uc9c0",
    tabs: {
      outline: "\ubaa9\ucc28",
      search: "\uac80\uc0c9",
      annotations: "\ubaa8\uc544\ubcf4\uae30"
    },
    noOutline: "\ucc3e\uc744 \uc218 \uc788\ub294 \uc81c\ubaa9\uc774 \uc5c6\uc5b4\uc694.",
    searchPlaceholder: "\ubb38\uc11c \ub0b4\uc5d0\uc11c \uac80\uc0c9",
    searchHint: "\ucc3e\uc744 \ub0b4\uc6a9\uc744 \uc785\ub825\ud558\uc138\uc694.",
    noSearchResults: "\uac80\uc0c9 \uacb0\uacfc\uac00 \uc5c6\uc5b4\uc694.",
    highlights: "\ud558\uc774\ub77c\uc774\ud2b8",
    notes: "\uba54\ubaa8",
    noHighlights: "\uc544\uc9c1 \ud558\uc774\ub77c\uc774\ud2b8\uac00 \uc5c6\uc5b4\uc694.",
    noNotes: "\uc544\uc9c1 \ubb38\uc11c \uba54\ubaa8\uac00 \uc5c6\uc5b4\uc694.",
    emptyNote: "\ube48 \uba54\ubaa8"
  };
}

function createSnippet(text: string, index: number, length: number) {
  const start = Math.max(0, index - 54);
  const end = Math.min(text.length, index + length + 72);
  const prefix = start > 0 ? "..." : "";
  const suffix = end < text.length ? "..." : "";
  return `${prefix}${text.slice(start, end).replace(/\s+/g, " ").trim()}${suffix}`;
}

function Snippet({ text, query }: { text: string; query: string }) {
  const term = query.trim();
  if (!term) {
    return <p>{text}</p>;
  }

  const index = text.toLocaleLowerCase().indexOf(term.toLocaleLowerCase());
  if (index < 0) {
    return <p>{text}</p>;
  }

  return (
    <p>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </p>
  );
}

function formatNoteRange(note: StickyNoteRecord, pageLabel: string) {
  if (!note.startPage) {
    return pageLabel;
  }

  if (note.endPage && note.endPage !== note.startPage) {
    return `${pageLabel} ${note.startPage}-${note.endPage}`;
  }

  return `${pageLabel} ${note.startPage}`;
}

const Drawer = styled.aside`
  position: fixed;
  top: calc(var(--reader-topbar-height, 64px) + 0.75rem);
  right: 0.85rem;
  z-index: 58;
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  width: min(390px, calc(100vw - 1.5rem));
  max-height: min(76vh, 720px);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 90%, transparent);
  color: var(--text);
  padding: 0.75rem;
  box-shadow: 0 18px 52px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(16px);

  @media (max-width: 760px) {
    right: 0.5rem;
    left: 0.5rem;
    width: auto;
    max-height: min(72vh, 680px);
  }
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 0.7rem;

  > div {
    min-width: 0;
  }

  strong,
  span {
    display: block;
    overflow-wrap: anywhere;
  }

  span {
    margin-top: 0.15rem;
    color: var(--muted);
    font-size: 0.78rem;
    line-height: 1.35;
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

const TabList = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  overflow: hidden;
  margin-bottom: 0.7rem;
  border: 1px solid var(--line);
  border-radius: 8px;

  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-height: 34px;
    min-width: 0;
    border: 0;
    border-right: 1px solid var(--line);
    background: var(--app-bg);
    color: var(--muted);
    cursor: pointer;
    font-size: 0.78rem;
    font-weight: 800;
  }

  button:last-of-type {
    border-right: 0;
  }

  button[data-active="true"] {
    background: var(--accent);
    color: white;
  }

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const Content = styled.div`
  min-height: 0;
  overflow-y: auto;
  padding-right: 0.1rem;
`;

const OutlineList = styled.div`
  display: grid;
  gap: 0.35rem;
`;

const OutlineButton = styled.button<{ $depth: number }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  min-height: 36px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  padding: 0.42rem 0.5rem 0.42rem ${({ $depth }) => 0.5 + Math.max(0, $depth - 1) * 0.7}rem;
  cursor: pointer;
  text-align: left;

  &[data-active="true"] {
    border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
    background: var(--accent-soft);
  }

  &:hover {
    background: color-mix(in srgb, var(--accent-soft) 70%, transparent);
  }

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: ${({ $depth }) => ($depth === 1 ? "0.9rem" : "0.84rem")};
    font-weight: ${({ $depth }) => ($depth === 1 ? 850 : $depth === 2 ? 780 : 650)};
  }

  small {
    color: var(--muted);
    font-size: 0.72rem;
  }
`;

const SearchPane = styled.div`
  display: grid;
  gap: 0.65rem;
`;

const SearchBox = styled.label`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 0.45rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--app-bg);
  color: var(--muted);
  padding: 0.5rem 0.65rem;

  input {
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    outline: none;
  }

  input::placeholder {
    color: color-mix(in srgb, var(--muted) 76%, transparent);
  }
`;

const ResultList = styled.div`
  display: grid;
  gap: 0.5rem;
`;

const ResultButton = styled.button`
  display: grid;
  gap: 0.35rem;
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 72%, transparent);
  color: var(--text);
  padding: 0.65rem;
  text-align: left;
  cursor: pointer;

  &:hover {
    border-color: color-mix(in srgb, var(--accent) 45%, var(--line));
    background: var(--accent-soft);
  }

  p {
    margin: 0;
    color: var(--muted);
    font-size: 0.82rem;
    line-height: 1.45;
  }

  mark {
    border-radius: 4px;
    background: color-mix(in srgb, #ffd54a 70%, transparent);
    color: #111318;
    padding: 0 0.12rem;
  }
`;

const ResultMeta = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.55rem;

  strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.84rem;
  }

  span {
    color: var(--muted);
    font-size: 0.72rem;
    white-space: nowrap;
  }
`;

const AnnotationsPane = styled.div`
  display: grid;
  gap: 0.65rem;
`;

const SectionTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.25rem;
  color: var(--muted);
  font-size: 0.78rem;
  font-weight: 850;
`;

const AnnotationButton = styled(ResultButton)``;

const AnnotationLine = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 0.42rem;
  color: var(--muted);
  font-size: 0.82rem;
  line-height: 1.45;

  span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;

const ColorDot = styled.span<{ $color: string }>`
  width: 0.78rem;
  height: 0.78rem;
  margin-top: 0.22rem;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 999px;
  background: ${({ $color }) =>
    $color === "green" ? "#60d394" : $color === "blue" ? "#5eb1ff" : $color === "red" ? "#ff6b6b" : "#ffd54a"};
`;

const NoteSnippet = styled.p`
  margin: 0;
  color: var(--muted);
  font-size: 0.82rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
`;

const Empty = styled.div`
  border: 1px dashed var(--line);
  border-radius: 8px;
  color: var(--muted);
  padding: 0.85rem;
  font-size: 0.84rem;
  line-height: 1.45;
`;
