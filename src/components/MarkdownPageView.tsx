"use client";

import styled from "@emotion/styled";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";

import type { HighlightColor, HighlightRecord, HighlightRange } from "@/lib/highlights/types";
import { applyDomHighlights, clearDomHighlights, highlightAtPoint, selectionToPageRange } from "@/lib/highlights/dom-range";
import type { MarkdownPage } from "@/lib/markdown/types";
import type { ReaderSettings } from "@/lib/client/settings";

import { MarkdownContent } from "./MarkdownContent";

type MarkdownPageViewProps = {
  page: MarkdownPage;
  settings: ReaderSettings;
  viewMode?: ReaderSettings["viewMode"];
  highlights: HighlightRecord[];
  restoreScrollRatio?: number;
  onScrollRatioChange?: (ratio: number) => void;
  onCreateHighlight: (page: number, range: HighlightRange, color: HighlightColor) => void;
  onDeleteHighlight: (highlightId: string) => void;
};

const colors: HighlightColor[] = ["yellow", "green", "blue", "red"];
const colorByKey: Record<string, HighlightColor> = {
  "1": "yellow",
  "2": "green",
  "3": "blue",
  "4": "red"
};
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export const MarkdownPageView = memo(function MarkdownPageView({
  page,
  settings,
  viewMode = "paged",
  highlights,
  restoreScrollRatio = 0,
  onScrollRatioChange,
  onCreateHighlight,
  onDeleteHighlight
}: MarkdownPageViewProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const restoredPageRef = useRef<string>();
  const [pendingRange, setPendingRange] = useState<HighlightRange | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const [deleteMenu, setDeleteMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const deleteLabel = settings.language === "ko" ? "\uD558\uC774\uB77C\uC774\uD2B8 \uC0AD\uC81C" : "Delete highlight";

  const clearHighlightUi = useCallback((clearSelection = false) => {
    if (clearSelection) {
      window.getSelection()?.removeAllRanges();
    }
    setPendingRange(null);
    setMenuPosition(null);
    setDeleteMenu(null);
  }, []);

  useBrowserLayoutEffect(() => {
    const element = contentRef.current;
    if (!element) {
      return;
    }

    applyDomHighlights(element, highlights);
    return () => clearDomHighlights(element);
  }, [page.markdown, settings.theme, highlights]);

  useEffect(() => {
    const element = contentRef.current;
    if (!element || restoreScrollRatio <= 0) {
      return;
    }

    const restoreKey = `${page.index}:${page.markdown.length}`;
    if (restoredPageRef.current === restoreKey) {
      return;
    }

    restoredPageRef.current = restoreKey;
    const frame = window.requestAnimationFrame(() => {
      const maxScroll = Math.max(element.scrollHeight - element.clientHeight, 0);
      element.scrollTop = maxScroll * Math.min(Math.max(restoreScrollRatio, 0), 1);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [page.index, page.markdown.length, restoreScrollRatio]);

  const captureSelection = useCallback(() => {
    const container = contentRef.current;
    if (!container) {
      return;
    }

    const range = selectionToPageRange(container, page.index);
    const selection = window.getSelection();

    if (!range || !selection || selection.rangeCount === 0) {
      clearHighlightUi();
      return;
    }

    const rect = selection.getRangeAt(0).getBoundingClientRect();
    setDeleteMenu(null);
    setPendingRange(range);
    setMenuPosition({
      x: rect.left + rect.width / 2,
      y: Math.max(12, rect.top - 44)
    });
  }, [clearHighlightUi, page.index]);

  const handleContentClick = useCallback((event: MouseEvent<HTMLElement>) => {
    const container = contentRef.current;
    if (!container) {
      clearHighlightUi();
      return;
    }

    const selectedText = window.getSelection()?.toString().trim();
    if (selectedText) {
      return;
    }

    const highlight = highlightAtPoint(container, highlights, event.clientX, event.clientY);
    if (!highlight) {
      clearHighlightUi();
      return;
    }

    event.stopPropagation();
    window.getSelection()?.removeAllRanges();
    setPendingRange(null);
    setMenuPosition(null);
    setDeleteMenu({
      id: highlight.id,
      x: event.clientX,
      y: Math.max(12, event.clientY - 42)
    });
  }, [clearHighlightUi, highlights]);

  const handleContentPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      const container = contentRef.current;
      if (!container) {
        clearHighlightUi();
        return;
      }

      if (window.getSelection()?.toString().trim()) {
        window.setTimeout(captureSelection, 0);
        return;
      }

      if (highlightAtPoint(container, highlights, event.clientX, event.clientY)) {
        return;
      }

      window.setTimeout(captureSelection, 0);
    },
    [captureSelection, clearHighlightUi, highlights]
  );

  const applyHighlight = useCallback((color: HighlightColor) => {
    if (pendingRange) {
      onCreateHighlight(page.index, pendingRange, color);
    }
    window.getSelection()?.removeAllRanges();
    setPendingRange(null);
    setMenuPosition(null);
  }, [onCreateHighlight, page.index, pendingRange]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return;
      }

      if (event.key === "Escape") {
        clearHighlightUi(true);
        return;
      }

      if (event.key.toLowerCase() === "h") {
        const selectedText = window.getSelection()?.toString().trim();
        if (selectedText) {
          event.preventDefault();
          captureSelection();
        }
        return;
      }

      const color = colorByKey[event.key];
      if (color && pendingRange) {
        event.preventDefault();
        applyHighlight(color);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [applyHighlight, captureSelection, clearHighlightUi, pendingRange]);

  return (
    <PageShell>
      <PageContent
        ref={contentRef}
        className="markdown-body"
        data-view-mode={viewMode}
        style={{ fontSize: settings.fontSize }}
        onScroll={(event) => {
          const element = event.currentTarget;
          const maxScroll = Math.max(element.scrollHeight - element.clientHeight, 0);
          onScrollRatioChange?.(maxScroll > 0 ? element.scrollTop / maxScroll : 0);
        }}
        onClick={handleContentClick}
        onPointerUp={handleContentPointerUp}
      >
        <MarkdownContent markdown={page.markdown} theme={settings.theme} />
      </PageContent>

      {menuPosition ? (
        <HighlightMenu data-reader-interactive="true" style={{ left: menuPosition.x, top: menuPosition.y }}>
          {colors.map((color) => (
            <ColorButton key={color} type="button" colorName={color} onClick={() => applyHighlight(color)} />
          ))}
        </HighlightMenu>
      ) : null}
      {deleteMenu ? (
        <HighlightDeleteMenu data-reader-interactive="true" style={{ left: deleteMenu.x, top: deleteMenu.y }}>
          <button
            type="button"
            onClick={() => {
              onDeleteHighlight(deleteMenu.id);
              setDeleteMenu(null);
            }}
          >
            {deleteLabel}
          </button>
        </HighlightDeleteMenu>
      ) : null}
    </PageShell>
  );
});

const PageShell = styled.div`
  position: relative;
  width: 100%;
`;

const PageContent = styled.article`
  --reader-content-gutter: clamp(1.5rem, 7vw, 5.25rem);

  width: min(780px, calc(100vw - var(--reader-content-gutter) - var(--reader-content-gutter)));
  height: calc(100vh - var(--reader-topbar-height, 64px) - 3px);
  margin: 0 auto;
  padding: clamp(1.25rem, 4vw, 2rem) clamp(0.35rem, 1.4vw, 0.85rem) 5rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-gutter: stable both-edges;
  scrollbar-width: thin;

  &::-webkit-scrollbar {
    width: 8px;
  }

  &::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: var(--scroll-thumb);
  }

  &[data-view-mode="scroll"] {
    height: auto;
    min-height: auto;
    overflow: visible;
    padding-bottom: 2.75rem;
    scrollbar-gutter: auto;
  }

  @media (max-width: 980px) {
    --reader-content-gutter: clamp(2rem, 6vw, 3rem);

    width: min(660px, calc(100vw - var(--reader-content-gutter) - var(--reader-content-gutter)));
    padding: 1.1rem clamp(0.45rem, 2vw, 0.85rem) 5.25rem;
  }

  @media (max-width: 760px) {
    --reader-content-gutter: clamp(1.35rem, 5vw, 2rem);

    width: calc(100vw - var(--reader-content-gutter) - var(--reader-content-gutter));
  }

  @media (max-width: 640px) {
    --reader-content-gutter: 1rem;

    padding: 0.9rem 0.35rem 5.5rem;
  }
`;

const HighlightMenu = styled.div`
  position: fixed;
  z-index: 50;
  display: flex;
  gap: 0.35rem;
  transform: translateX(-50%);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  padding: 0.35rem;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.22);
`;

const swatches: Record<HighlightColor, string> = {
  yellow: "#ffd54a",
  green: "#60d394",
  blue: "#5eb1ff",
  red: "#ff6b6b"
};

const ColorButton = styled.button<{ colorName: HighlightColor }>`
  width: 28px;
  height: 28px;
  border: 1px solid rgba(0, 0, 0, 0.12);
  border-radius: 999px;
  background: ${({ colorName }) => swatches[colorName]};
  cursor: pointer;
`;

const HighlightDeleteMenu = styled.div`
  position: fixed;
  z-index: 50;
  transform: translateX(-50%);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  padding: 0.25rem;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.18);

  button {
    min-height: 30px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--danger);
    padding: 0 0.6rem;
    cursor: pointer;
    font-size: 0.84rem;
    font-weight: 800;
  }

  button:hover {
    background: var(--accent-soft);
  }
`;

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}
