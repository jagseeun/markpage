"use client";

import styled from "@emotion/styled";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileDown,
  HelpCircle,
  Home,
  List,
  ListTree,
  MoreHorizontal,
  PanelRightOpen,
  Search,
  Settings,
  StickyNote,
  X
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { getCopy } from "@/lib/client/i18n";
import { downloadDocxDocument, downloadTextDocument } from "@/lib/client/document-export";
import type { ReaderSettings } from "@/lib/client/settings";
import type { HighlightColor, HighlightRecord, HighlightRange } from "@/lib/highlights/types";
import type { MarkdownPage } from "@/lib/markdown/types";

import { MarkdownPageView } from "./MarkdownPageView";
import { PrintExportDocument } from "./PrintExportDocument";
import type { ReaderToolsTab } from "./ReaderToolsDrawer";

const EMPTY_HIGHLIGHTS: HighlightRecord[] = [];
const EDGE_PAGE_CLICK_RATIO = 0.12;
const SWIPE_PAGE_THRESHOLD_PX = 90;
const SWIPE_MAX_ANGLE_DEGREES = 22;

type ViewerScreenProps = {
  title: string;
  pages: MarkdownPage[];
  currentPage: number;
  settings: ReaderSettings;
  highlights: HighlightRecord[];
  initialScrollRatio: number;
  bookmarked: boolean;
  bookmarkCount: number;
  onPageChange: (page: number) => void;
  onScrollRatioChange: (ratio: number) => void;
  onBackHome: () => void;
  onOpenNotes: () => void;
  onOpenBookmarks: () => void;
  onOpenReaderTools: (tab?: ReaderToolsTab) => void;
  onToggleBookmark: () => void;
  onOpenDocumentEditor: () => void;
  onOpenSettings: () => void;
  onCreateHighlight: (page: number, range: HighlightRange, color: HighlightColor) => void;
  onDeleteHighlight: (highlightId: string) => void;
};

type OutlinePeekEntry = {
  id: string;
  title: string;
  depth: number;
  page: number;
};

export function ViewerScreen({
  title,
  pages,
  currentPage,
  settings,
  highlights,
  initialScrollRatio,
  bookmarked,
  bookmarkCount,
  onPageChange,
  onScrollRatioChange,
  onBackHome,
  onOpenNotes,
  onOpenBookmarks,
  onOpenReaderTools,
  onToggleBookmark,
  onOpenDocumentEditor,
  onOpenSettings,
  onCreateHighlight,
  onDeleteHighlight
}: ViewerScreenProps) {
  const text = getCopy(settings.language);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const outlineListRef = useRef<HTMLDivElement | null>(null);
  const suppressPageClickUntilRef = useRef(0);
  const restoredScrollKeyRef = useRef<string>();
  const outlineCloseTimerRef = useRef<number | null>(null);
  const [menuCollapsed, setMenuCollapsed] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [outlinePeekOpen, setOutlinePeekOpen] = useState(false);
  const [printRequestId, setPrintRequestId] = useState(0);
  const current = pages[Math.max(0, currentPage - 1)] ?? pages[0];
  const shortcutText = settings.language === "ko" ? koShortcutText : enShortcutText;
  const progress = pages.length > 0 ? Math.round((currentPage / pages.length) * 100) : 0;
  const outline = useMemo<OutlinePeekEntry[]>(
    () =>
      pages.flatMap((page) =>
        page.blocks
          .filter((block) => block.type === "heading" && (block.depth ?? 7) <= 3)
          .map((block) => ({
            id: block.id,
            title: block.text || block.raw.replace(/^#+\s*/, "") || text.untitled,
            depth: block.depth ?? 3,
            page: page.index
          }))
      ),
    [pages, text.untitled]
  );
  const highlightsByPage = useMemo(() => {
    const grouped = new Map<number, HighlightRecord[]>();
    highlights.forEach((highlight) => {
      grouped.set(highlight.page, [...(grouped.get(highlight.page) ?? []), highlight]);
    });
    return grouped;
  }, [highlights]);
  const progressLabel = useMemo(() => {
    if (settings.progressMode === "percent") {
      return `${progress}%`;
    }
    if (settings.progressMode === "page") {
      return `${currentPage} / ${pages.length}`;
    }
    return `${progress}% | ${currentPage} / ${pages.length}`;
  }, [currentPage, pages.length, progress, settings.progressMode]);

  const go = useCallback((delta: number) => {
    onPageChange(clampPage(currentPage + delta, pages.length));
  }, [currentPage, onPageChange, pages.length]);

  const jumpToPage = useCallback((page: number) => {
    const nextPage = clampPage(page, pages.length);
    onPageChange(nextPage);

    if (settings.viewMode === "scroll") {
      window.requestAnimationFrame(() => {
        scrollRef.current?.querySelector<HTMLElement>(`[data-page-index="${nextPage}"]`)?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      });
    }
  }, [onPageChange, pages.length, settings.viewMode]);

  const clearOutlineCloseTimer = useCallback(() => {
    if (outlineCloseTimerRef.current !== null) {
      window.clearTimeout(outlineCloseTimerRef.current);
      outlineCloseTimerRef.current = null;
    }
  }, []);

  const openOutlinePeek = useCallback(() => {
    clearOutlineCloseTimer();
    if (outline.length > 0) {
      setOutlinePeekOpen(true);
    }
  }, [clearOutlineCloseTimer, outline.length]);

  const scheduleOutlinePeekClose = useCallback(() => {
    clearOutlineCloseTimer();
    outlineCloseTimerRef.current = window.setTimeout(() => {
      setOutlinePeekOpen(false);
      outlineCloseTimerRef.current = null;
    }, 700);
  }, [clearOutlineCloseTimer]);

  useEffect(() => clearOutlineCloseTimer, [clearOutlineCloseTimer]);

  useEffect(() => {
    if (!outlinePeekOpen) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      outlineListRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({
        block: "nearest"
      });
    });

    return () => window.cancelAnimationFrame(frame);
  }, [currentPage, outlinePeekOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        return;
      }

      if (event.key === "Escape") {
        setActionsOpen(false);
        setHelpOpen(false);
        return;
      }

      if (event.key === "?" || event.key === "/") {
        event.preventDefault();
        setHelpOpen(true);
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setActionsOpen(false);
        onOpenReaderTools("search");
        return;
      }

      if (event.key.toLowerCase() === "t") {
        event.preventDefault();
        setActionsOpen(false);
        onOpenReaderTools("outline");
        return;
      }

      if (event.key.toLowerCase() === "a") {
        event.preventDefault();
        setActionsOpen(false);
        onOpenReaderTools("annotations");
        return;
      }

      if (event.key.toLowerCase() === "n") {
        event.preventDefault();
        onOpenNotes();
        return;
      }

      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        onOpenSettings();
        return;
      }

      if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        onToggleBookmark();
        return;
      }

      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        onOpenBookmarks();
        return;
      }

      if (settings.viewMode === "paged") {
        if (event.key === "ArrowRight") {
          go(1);
        }
        if (event.key === "ArrowLeft") {
          go(-1);
        }
      }

      if (settings.viewMode === "scroll") {
        if (event.key === "PageDown") {
          go(1);
          scrollRef.current?.querySelector(`[data-page-index="${clampPage(currentPage + 1, pages.length)}"]`)?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        }
        if (event.key === "PageUp") {
          go(-1);
          scrollRef.current?.querySelector(`[data-page-index="${clampPage(currentPage - 1, pages.length)}"]`)?.scrollIntoView({
            behavior: "smooth",
            block: "start"
          });
        }
      }
    };

    const onMouseUp = (event: MouseEvent) => {
      if (settings.viewMode !== "paged") {
        return;
      }
      if (event.button === 3) {
        go(-1);
      }
      if (event.button === 4) {
        go(1);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [
    currentPage,
    go,
    onOpenBookmarks,
    onOpenNotes,
    onOpenReaderTools,
    onOpenSettings,
    onToggleBookmark,
    pages.length,
    settings.viewMode
  ]);

  useEffect(() => {
    if (settings.viewMode !== "scroll") {
      return;
    }

    const root = scrollRef.current;
    if (!root) {
      return;
    }

    const onScroll = () => {
      const maxScroll = Math.max(root.scrollHeight - root.clientHeight, 0);
      onScrollRatioChange(maxScroll > 0 ? root.scrollTop / maxScroll : 0);

      const pageNodes = Array.from(root.querySelectorAll<HTMLElement>("[data-page-index]"));
      const top = root.scrollTop + 120;
      const active = pageNodes
        .filter((node) => node.offsetTop <= top)
        .at(-1)
        ?.dataset.pageIndex;

      if (active) {
        const nextPage = Number(active);
        if (nextPage !== currentPage) {
          onPageChange(nextPage);
        }
      }
    };

    root.addEventListener("scroll", onScroll, { passive: true });
    return () => root.removeEventListener("scroll", onScroll);
  }, [currentPage, onPageChange, onScrollRatioChange, settings.viewMode]);

  useEffect(() => {
    if (settings.viewMode !== "scroll" || initialScrollRatio <= 0) {
      return;
    }

    const root = scrollRef.current;
    if (!root) {
      return;
    }

    const restoreKey = `${pages.length}:${initialScrollRatio.toFixed(4)}`;
    if (restoredScrollKeyRef.current === restoreKey) {
      return;
    }

    restoredScrollKeyRef.current = restoreKey;
    const frame = window.requestAnimationFrame(() => {
      const maxScroll = Math.max(root.scrollHeight - root.clientHeight, 0);
      root.scrollTop = maxScroll * Math.min(Math.max(initialScrollRatio, 0), 1);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [initialScrollRatio, pages.length, settings.viewMode]);

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const runAction = (action: () => void) => {
    action();
    setActionsOpen(false);
  };
  const requestPdfExport = () => {
    setPrintRequestId((currentId) => currentId + 1);
  };
  const requestDocxExport = () => {
    downloadDocxDocument(title, pages);
  };
  const requestTextExport = () => {
    downloadTextDocument(title, pages);
  };

  return (
    <ViewerShell data-theme={settings.theme} data-menu-collapsed={menuCollapsed}>
      {menuCollapsed ? (
        <ExpandMenuButton type="button" onClick={() => setMenuCollapsed(false)} aria-label={text.expandMenu}>
          <ChevronDown size={18} />
        </ExpandMenuButton>
      ) : (
        <TopBar>
          <button type="button" onClick={onBackHome} aria-label={text.backHome}>
            <Home size={18} />
          </button>
          <TitleBlock
            tabIndex={outline.length > 0 ? 0 : undefined}
            role={outline.length > 0 ? "button" : undefined}
            aria-label={outline.length > 0 ? shortcutText.showOutlinePeek : undefined}
            data-outline-available={outline.length > 0}
            onClick={openOutlinePeek}
            onFocus={openOutlinePeek}
            onBlur={scheduleOutlinePeekClose}
            onMouseEnter={openOutlinePeek}
            onMouseLeave={scheduleOutlinePeekClose}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                openOutlinePeek();
              }
            }}
          >
            <strong>{title}</strong>
            <TitleMeta>
              <span>{current?.title ?? text.untitled}</span>
              {bookmarked ? <BookmarkStatus>{shortcutText.bookmarked}</BookmarkStatus> : null}
            </TitleMeta>
          </TitleBlock>
          <TopActions>
            <ProgressText>{progressLabel}</ProgressText>
            <BookmarkTopButton
              type="button"
              data-active={bookmarked}
              onClick={onToggleBookmark}
              aria-label={bookmarked ? shortcutText.removeBookmark : shortcutText.addBookmark}
              title={bookmarked ? shortcutText.removeBookmark : shortcutText.addBookmark}
            >
              <Bookmark size={18} fill={bookmarked ? "currentColor" : "none"} />
            </BookmarkTopButton>
            <button type="button" onClick={() => onOpenReaderTools("search")} aria-label={shortcutText.openSearch} title={shortcutText.search}>
              <Search size={18} />
            </button>
            <button type="button" onClick={() => setHelpOpen(true)} aria-label={shortcutText.openHelp} title={shortcutText.help}>
              <HelpCircle size={18} />
            </button>
            <ActionMenuRoot>
              <button
                type="button"
                onClick={() => setActionsOpen((open) => !open)}
                aria-label={shortcutText.moreActions}
                title={shortcutText.moreActions}
              >
                <MoreHorizontal size={18} />
              </button>
              {actionsOpen ? (
                <ActionMenu>
                  <button type="button" onClick={() => runAction(() => onOpenReaderTools("outline"))}>
                    <PanelRightOpen size={16} />
                    <span>{shortcutText.readerTools}</span>
                    <kbd>T</kbd>
                  </button>
                  <button type="button" onClick={() => runAction(() => onOpenReaderTools("search"))}>
                    <Search size={16} />
                    <span>{shortcutText.searchDocument}</span>
                    <kbd>Ctrl/⌘K</kbd>
                  </button>
                  <button type="button" onClick={() => runAction(onOpenNotes)}>
                    <StickyNote size={16} />
                    <span>{text.notes}</span>
                    <kbd>N</kbd>
                  </button>
                  <button type="button" onClick={() => runAction(onToggleBookmark)} data-active={bookmarked}>
                    <Bookmark size={16} fill={bookmarked ? "currentColor" : "none"} />
                    <span>{bookmarked ? shortcutText.removeBookmark : shortcutText.addBookmark}</span>
                    <kbd>B</kbd>
                  </button>
                  <button type="button" onClick={() => runAction(onOpenBookmarks)}>
                    <List size={16} />
                    <span>
                      {shortcutText.bookmarkedPages} ({bookmarkCount})
                    </span>
                    <kbd>F</kbd>
                  </button>
                  <button type="button" onClick={() => runAction(requestPdfExport)}>
                    <FileDown size={16} />
                    <span>{shortcutText.exportPdf}</span>
                  </button>
                  <button type="button" onClick={() => runAction(requestDocxExport)}>
                    <FileDown size={16} />
                    <span>{shortcutText.exportDocx}</span>
                  </button>
                  <button type="button" onClick={() => runAction(requestTextExport)}>
                    <FileDown size={16} />
                    <span>{shortcutText.exportTxt}</span>
                  </button>
                  <button type="button" onClick={() => runAction(onOpenDocumentEditor)}>
                    <Edit3 size={16} />
                    <span>{text.editDocument}</span>
                  </button>
                  <button type="button" onClick={() => runAction(onOpenSettings)}>
                    <Settings size={16} />
                    <span>{text.settings}</span>
                    <kbd>S</kbd>
                  </button>
                  <button type="button" onClick={() => runAction(() => setMenuCollapsed(true))}>
                    <X size={16} />
                    <span>{text.collapseMenu}</span>
                  </button>
                </ActionMenu>
              ) : null}
            </ActionMenuRoot>
          </TopActions>
        </TopBar>
      )}
      <ProgressBar>
        <span style={{ width: `${progress}%` }} />
      </ProgressBar>

      {outline.length > 0 ? (
        <OutlinePeek
          data-reader-interactive="true"
          data-open={outlinePeekOpen}
          aria-label={shortcutText.outline}
          onMouseEnter={openOutlinePeek}
          onMouseLeave={scheduleOutlinePeekClose}
          onFocus={openOutlinePeek}
          onBlur={scheduleOutlinePeekClose}
        >
          <OutlinePeekPanel>
            <OutlinePeekHeader>
              <ListTree size={16} />
              <div>
                <strong>{shortcutText.outline}</strong>
                <span>{current?.title ?? text.untitled}</span>
              </div>
            </OutlinePeekHeader>
            <OutlinePeekList ref={outlineListRef}>
              {outline.map((entry) => (
                <OutlinePeekButton
                  key={entry.id}
                  type="button"
                  $depth={entry.depth}
                  data-active={entry.page === currentPage}
                  onClick={(event) => {
                    jumpToPage(entry.page);
                    setOutlinePeekOpen(false);
                    event.currentTarget.blur();
                  }}
                >
                  <span>{entry.title}</span>
                  <small>
                    {text.page} {entry.page}
                  </small>
                </OutlinePeekButton>
              ))}
            </OutlinePeekList>
          </OutlinePeekPanel>
          <OutlinePeekHandle
            type="button"
            onClick={(event) =>
              setOutlinePeekOpen((open) => {
                if (open) {
                  event.currentTarget.blur();
                }
                return !open;
              })
            }
            aria-label={outlinePeekOpen ? shortcutText.hideOutlinePeek : shortcutText.showOutlinePeek}
          >
            <ListTree size={18} />
          </OutlinePeekHandle>
        </OutlinePeek>
      ) : null}

      {settings.viewMode === "paged" ? (
        <PagedViewport
          onClick={(event) => {
            const target = event.target as HTMLElement;
            if (isReaderInteractiveTarget(target)) {
              return;
            }

            if (Date.now() < suppressPageClickUntilRef.current || window.getSelection()?.toString().trim()) {
              return;
            }

            const xRatio = event.clientX / Math.max(window.innerWidth, 1);
            if (xRatio <= EDGE_PAGE_CLICK_RATIO) {
              go(-1);
            }
            if (xRatio >= 1 - EDGE_PAGE_CLICK_RATIO) {
              go(1);
            }
          }}
          onPointerDown={(event) => {
            if (isReaderInteractiveTarget(event.target)) {
              touchStart.current = null;
              return;
            }

            touchStart.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerUp={(event) => {
            if (isReaderInteractiveTarget(event.target)) {
              touchStart.current = null;
              return;
            }

            const start = touchStart.current;
            touchStart.current = null;
            if (!start) {
              return;
            }
            const dx = event.clientX - start.x;
            const dy = event.clientY - start.y;
            const distance = Math.hypot(dx, dy);
            const angle = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
            const horizontal = angle <= SWIPE_MAX_ANGLE_DEGREES || angle >= 180 - SWIPE_MAX_ANGLE_DEGREES;

            if (distance > 3 || window.getSelection()?.toString().trim()) {
              suppressPageClickUntilRef.current = Date.now() + 650;
            }

            if (Math.abs(dx) >= SWIPE_PAGE_THRESHOLD_PX && horizontal) {
              if (window.getSelection()?.toString().trim()) {
                return;
              }
              go(dx < 0 ? 1 : -1);
            }
          }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={current?.index ?? 1}
              initial={{ x: 80, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -80, opacity: 0 }}
              transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
            >
              {current ? (
                <MarkdownPageView
                  page={current}
                  settings={settings}
                  viewMode={settings.viewMode}
                  highlights={highlightsByPage.get(current.index) ?? EMPTY_HIGHLIGHTS}
                  restoreScrollRatio={initialScrollRatio}
                  onScrollRatioChange={onScrollRatioChange}
                  onCreateHighlight={onCreateHighlight}
                  onDeleteHighlight={onDeleteHighlight}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>
          {settings.pagerPosition === "sides" ? (
            <SidePager>
              <button
                type="button"
                data-side="left"
                onClick={() => go(-1)}
                disabled={currentPage <= 1}
                aria-label={text.previousPage}
              >
                <ChevronLeft size={22} />
              </button>
              <PageBubble>
                {currentPage} / {pages.length}
              </PageBubble>
              <button
                type="button"
                data-side="right"
                onClick={() => go(1)}
                disabled={currentPage >= pages.length}
                aria-label={text.nextPage}
              >
                <ChevronRight size={22} />
              </button>
            </SidePager>
          ) : (
            <FloatingPager data-position={settings.pagerPosition}>
              <button type="button" onClick={() => go(-1)} disabled={currentPage <= 1} aria-label={text.previousPage}>
                <ChevronLeft size={18} />
              </button>
              <span>
                {currentPage} / {pages.length}
              </span>
              <button type="button" onClick={() => go(1)} disabled={currentPage >= pages.length} aria-label={text.nextPage}>
                <ChevronRight size={18} />
              </button>
            </FloatingPager>
          )}
        </PagedViewport>
      ) : (
        <ScrollViewport ref={scrollRef}>
          {pages.map((page) => (
            <ScrollPage key={page.index} data-page-index={page.index}>
              <PageDivider>
                <span>
                  {text.page} {page.index}
                </span>
              </PageDivider>
              <MarkdownPageView
                page={page}
                settings={settings}
                viewMode={settings.viewMode}
                highlights={highlightsByPage.get(page.index) ?? EMPTY_HIGHLIGHTS}
                restoreScrollRatio={page.index === currentPage ? initialScrollRatio : 0}
                onScrollRatioChange={page.index === currentPage ? onScrollRatioChange : undefined}
                onCreateHighlight={onCreateHighlight}
                onDeleteHighlight={onDeleteHighlight}
              />
            </ScrollPage>
          ))}
        </ScrollViewport>
      )}
      {helpOpen ? <ShortcutHelp text={shortcutText} onClose={() => setHelpOpen(false)} /> : null}
      {printRequestId > 0 ? (
        <PrintExportDocument
          title={title}
          pages={pages}
          highlights={highlights}
          settings={settings}
          printRequestId={printRequestId}
        />
      ) : null}
    </ViewerShell>
  );
}

function clampPage(page: number, total: number) {
  return Math.min(Math.max(page, 1), Math.max(total, 1));
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

function isReaderInteractiveTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(
    target.closest(
      [
        "a",
        "button",
        "input",
        "textarea",
        "select",
        "mark",
        "[data-reader-interactive='true']",
        ".code-block-shell",
        ".code-block-scroll",
        ".table-scroll"
      ].join(", ")
    )
  );
}


const koShortcutText = {
  help: "\uB3C4\uC6C0\uB9D0",
  openHelp: "\uB3C4\uC6C0\uB9D0 \uC5F4\uAE30",
  closeHelp: "\uB3C4\uC6C0\uB9D0 \uB2EB\uAE30",
  moreActions: "\uB354\uBCF4\uAE30",
  readerTools: "\uBB38\uC11C \uB3C4\uAD6C",
  outline: "\uBAA9\uCC28",
  showOutlinePeek: "\uBAA9\uCC28 \uBCF4\uAE30",
  hideOutlinePeek: "\uBAA9\uCC28 \uC811\uAE30",
  search: "\uAC80\uC0C9",
  openSearch: "\uBB38\uC11C \uAC80\uC0C9 \uC5F4\uAE30",
  searchDocument: "\uBB38\uC11C \uAC80\uC0C9",
  bookmarked: "\uC990\uACA8\uCC3E\uAE30\uB428",
  addBookmark: "\uD604\uC7AC \uD654\uBA74 \uC990\uACA8\uCC3E\uAE30",
  removeBookmark: "\uD604\uC7AC \uD654\uBA74 \uC990\uACA8\uCC3E\uAE30 \uD574\uC81C",
  bookmarkedPages: "\uC990\uACA8\uCC3E\uAE30\uD55C \uD654\uBA74 \uBCF4\uAE30",
  exportPdf: "PDF\uB85C \uC800\uC7A5",
  exportDocx: "DOCX\uB85C \uC800\uC7A5",
  exportTxt: "TXT\uB85C \uC800\uC7A5",
  bookmarkList: "\uC990\uACA8\uCC3E\uAE30 \uBAA9\uB85D",
  title: "\uB2E8\uCD95\uD0A4",
  hint: "\uC785\uB825\uCC3D\uC5D0 \uCEE4\uC11C\uAC00 \uC788\uC744 \uB54C\uB294 \uB2E8\uCD95\uD0A4\uAC00 \uAEBC\uC9D1\uB2C8\uB2E4.",
  rows: [
    ["Left / Right", "\uC774\uC804/\uB2E4\uC74C \uD398\uC774\uC9C0"],
    ["PageUp / PageDown", "\uC2A4\uD06C\uB864 \uBAA8\uB4DC\uC5D0\uC11C \uD398\uC774\uC9C0 \uC774\uB3D9"],
    ["T", "\uBAA9\uCC28 \uC5F4\uAE30"],
    ["Ctrl/\u2318 + K", "\uBB38\uC11C \uAC80\uC0C9"],
    ["A", "\uD558\uC774\uB77C\uC774\uD2B8/\uBA54\uBAA8 \uBAA8\uC544\uBCF4\uAE30"],
    ["N", "\uBA54\uBAA8 \uC5F4\uAE30/\uB2EB\uAE30"],
    ["H", "\uC120\uD0DD\uD55C \uD14D\uC2A4\uD2B8\uC758 \uD558\uC774\uB77C\uC774\uD2B8 \uBA54\uB274"],
    ["1 / 2 / 3 / 4", "\uB178\uB791/\uCD08\uB85D/\uD30C\uB791/\uBE68\uAC15 \uD558\uC774\uB77C\uC774\uD2B8"],
    ["B", "\uD604\uC7AC \uD654\uBA74 \uC990\uACA8\uCC3E\uAE30/\uD574\uC81C"],
    ["F", "\uC990\uACA8\uCC3E\uAE30\uD55C \uD654\uBA74 \uBCF4\uAE30"],
    ["S", "\uC124\uC815 \uC5F4\uAE30"],
    ["? or /", "\uB3C4\uC6C0\uB9D0 \uC5F4\uAE30"],
    ["Esc", "\uBA54\uB274 \uB2EB\uAE30 \uB610\uB294 \uC120\uD0DD \uD574\uC81C"]
  ]
};

const enShortcutText = {
  help: "Help",
  openHelp: "Open help",
  closeHelp: "Close help",
  moreActions: "More actions",
  readerTools: "Document tools",
  outline: "Outline",
  showOutlinePeek: "Show outline",
  hideOutlinePeek: "Hide outline",
  search: "Search",
  openSearch: "Open document search",
  searchDocument: "Search document",
  bookmarked: "Bookmarked",
  addBookmark: "Bookmark this screen",
  removeBookmark: "Remove bookmark",
  bookmarkedPages: "Bookmarked screens",
  exportPdf: "Save as PDF",
  exportDocx: "Save as DOCX",
  exportTxt: "Save as TXT",
  bookmarkList: "Bookmark list",
  title: "Shortcuts",
  hint: "Shortcuts are disabled while typing in an input.",
  rows: [
    ["Left / Right", "Previous/next page"],
    ["PageUp / PageDown", "Move pages in scroll mode"],
    ["T", "Open outline"],
    ["Ctrl/\u2318 + K", "Search document"],
    ["A", "Highlights and notes"],
    ["N", "Open/close notes"],
    ["H", "Open highlight menu for selected text"],
    ["1 / 2 / 3 / 4", "Yellow/green/blue/red highlight"],
    ["B", "Bookmark/remove current screen"],
    ["F", "Bookmarked screens"],
    ["S", "Open settings"],
    ["? or /", "Open help"],
    ["Esc", "Close menus or clear selection"]
  ]
};

function ShortcutHelp({
  text,
  onClose
}: {
  text: typeof koShortcutText;
  onClose: () => void;
}) {
  return (
    <HelpOverlay onMouseDown={onClose}>
      <HelpPanel onMouseDown={(event) => event.stopPropagation()}>
        <HelpHeader>
          <strong>{text.title}</strong>
          <button type="button" onClick={onClose} aria-label={text.closeHelp}>
            <X size={17} />
          </button>
        </HelpHeader>
        <ShortcutList>
          {text.rows.map(([key, description]) => (
            <ShortcutRow key={key}>
              <kbd>{key}</kbd>
              <span>{description}</span>
            </ShortcutRow>
          ))}
        </ShortcutList>
        <HelpHint>{text.hint}</HelpHint>
      </HelpPanel>
    </HelpOverlay>
  );
}

const ViewerShell = styled.div`
  --reader-topbar-height: 64px;

  min-height: 100vh;
  background: var(--app-bg);
  color: var(--text);

  &[data-menu-collapsed="true"] {
    --reader-topbar-height: 0px;
  }

  @media (max-width: 760px) {
    --reader-topbar-height: 56px;
  }
`;

const TopBar = styled.header`
  position: sticky;
  top: 0;
  z-index: 20;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  min-height: var(--reader-topbar-height);
  border-bottom: 1px solid var(--line);
  background: color-mix(in srgb, var(--app-bg) 92%, transparent);
  padding: 0 1rem;
  backdrop-filter: blur(12px);

  button {
    display: inline-grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    color: var(--text);
    cursor: pointer;
  }

  button[data-active="true"] {
    border-color: var(--accent);
    color: var(--accent);
  }

  @media (max-width: 760px) {
    gap: 0.5rem;
    padding: 0 0.65rem;

    button {
      width: 34px;
      height: 34px;
    }
  }
`;

const TitleBlock = styled.div`
  min-width: 0;

  &[data-outline-available="true"] {
    border-radius: 8px;
    cursor: pointer;
  }

  &[data-outline-available="true"]:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--accent) 56%, transparent);
    outline-offset: 4px;
  }

  strong,
  span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  span {
    color: var(--muted);
    font-size: 0.85rem;
  }
`;

const TitleMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 0.45rem;
  min-width: 0;

  > span {
    min-width: 0;
    flex: 0 1 auto;
  }
`;

const BookmarkStatus = styled.div`
  flex: 0 0 auto;
  border: 1px solid color-mix(in srgb, var(--accent) 42%, var(--line));
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent);
  padding: 0.08rem 0.42rem;
  font-size: 0.68rem;
  font-weight: 850;
  line-height: 1.35;

  @media (max-width: 760px) {
    display: none;
  }
`;

const TopActions = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-width: 0;

  @media (max-width: 760px) {
    gap: 0.35rem;
  }
`;

const BookmarkTopButton = styled.button`
  position: relative;

  &[data-active="true"] {
    background: var(--accent-soft);
  }

  &[data-active="true"]::after {
    content: "";
    position: absolute;
    right: 7px;
    top: 7px;
    width: 7px;
    height: 7px;
    border: 1px solid var(--panel);
    border-radius: 999px;
    background: var(--accent);
  }
`;

const ActionMenuRoot = styled.div`
  position: relative;
`;

const ActionMenu = styled.div`
  position: absolute;
  top: calc(100% + 0.5rem);
  right: 0;
  z-index: 45;
  display: grid;
  width: min(260px, calc(100vw - 1rem));
  gap: 0.25rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 94%, transparent);
  padding: 0.4rem;
  box-shadow: 0 18px 42px rgba(15, 23, 42, 0.16);
  backdrop-filter: blur(14px);

  button {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.55rem;
    width: 100%;
    height: auto;
    min-height: 36px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    padding: 0 0.55rem;
    text-align: left;
  }

  button:hover,
  button[data-active="true"] {
    background: var(--accent-soft);
  }

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  kbd {
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--panel);
    color: var(--muted);
    padding: 0.05rem 0.32rem;
    font-size: 0.72rem;
    font-weight: 800;
  }
`;

const HelpOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 70;
  display: grid;
  place-items: center;
  background: rgba(15, 23, 42, 0.18);
  padding: 1rem;
`;

const HelpPanel = styled.section`
  display: grid;
  gap: 0.8rem;
  width: min(440px, 100%);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 95%, transparent);
  color: var(--text);
  padding: 0.9rem;
  box-shadow: 0 24px 64px rgba(15, 23, 42, 0.22);
  backdrop-filter: blur(16px);
`;

const HelpHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;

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

const ShortcutList = styled.div`
  display: grid;
  gap: 0.35rem;
`;

const ShortcutRow = styled.div`
  display: grid;
  grid-template-columns: 116px minmax(0, 1fr);
  align-items: center;
  gap: 0.75rem;
  min-height: 32px;
  border-radius: 8px;
  padding: 0.2rem 0.25rem;

  kbd {
    justify-self: start;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--app-bg);
    color: var(--text);
    padding: 0.18rem 0.45rem;
    font-size: 0.78rem;
    font-weight: 800;
  }

  span {
    color: var(--muted);
    font-size: 0.86rem;
    line-height: 1.35;
  }

  @media (max-width: 420px) {
    grid-template-columns: 1fr;
    gap: 0.25rem;
  }
`;

const HelpHint = styled.p`
  margin: 0;
  color: var(--muted);
  font-size: 0.82rem;
`;

const ProgressText = styled.span`
  color: var(--muted);
  font-size: 0.9rem;
  white-space: nowrap;

  @media (max-width: 640px) {
    max-width: 70px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const ExpandMenuButton = styled.button`
  position: fixed;
  top: 0.6rem;
  left: 0.6rem;
  z-index: 35;
  display: inline-grid;
  width: 38px;
  height: 38px;
  place-items: center;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text);
  cursor: pointer;
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
`;

const ProgressBar = styled.div`
  position: sticky;
  top: var(--reader-topbar-height);
  z-index: 19;
  height: 3px;
  background: var(--line);

  span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 180ms ease;
  }
`;

const OutlinePeek = styled.nav`
  --outline-panel-width: clamp(232px, 32vw, 276px);

  position: fixed;
  top: calc(var(--reader-topbar-height, 64px) + 0.85rem);
  bottom: 1rem;
  left: 0;
  z-index: 28;
  display: grid;
  grid-template-columns: minmax(0, var(--outline-panel-width)) 42px;
  width: calc(var(--outline-panel-width) + 42px);
  max-height: calc(100vh - var(--reader-topbar-height, 64px) - 1.85rem);
  color: var(--text);
  transform: translateX(calc(-100% + 42px));
  transition: transform 180ms ease;

  &:hover,
  &:focus-within,
  &[data-open="true"] {
    transform: translateX(0);
  }

  @media (max-width: 760px) {
    --outline-panel-width: min(244px, calc(100vw - 50px));
  }

  @media (max-width: 540px) {
    display: none;
  }
`;

const OutlinePeekPanel = styled.div`
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-left: 0;
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--panel) 92%, transparent);
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.18);
  backdrop-filter: blur(16px);
`;

const OutlinePeekHeader = styled.div`
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
  min-height: 48px;
  border-bottom: 1px solid var(--line);
  padding: 0.65rem 0.75rem;

  div {
    min-width: 0;
  }

  strong,
  span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  strong {
    font-size: 0.86rem;
  }

  span {
    margin-top: 0.1rem;
    color: var(--muted);
    font-size: 0.76rem;
  }
`;

const OutlinePeekList = styled.div`
  min-height: 0;
  overflow-y: auto;
  padding: 0.45rem;
`;

const OutlinePeekButton = styled.button<{ $depth: number }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.45rem;
  width: 100%;
  min-height: 34px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  padding: 0.4rem 0.48rem 0.4rem ${({ $depth }) => 0.48 + Math.max(0, $depth - 1) * 0.65}rem;
  text-align: left;
  cursor: pointer;

  &:hover,
  &[data-active="true"] {
    background: var(--accent-soft);
  }

  &[data-active="true"] {
    border-color: color-mix(in srgb, var(--accent) 42%, var(--line));
  }

  span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: ${({ $depth }) => ($depth === 1 ? "0.86rem" : $depth === 2 ? "0.82rem" : "0.78rem")};
    font-weight: ${({ $depth }) => ($depth === 1 ? 850 : $depth === 2 ? 760 : 650)};
  }

  small {
    color: var(--muted);
    font-size: 0.68rem;
    white-space: nowrap;
  }
`;

const OutlinePeekHandle = styled.button`
  align-self: start;
  display: inline-grid;
  width: 42px;
  height: 48px;
  place-items: center;
  margin-top: 0.35rem;
  border: 1px solid var(--line);
  border-left: 0;
  border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  color: var(--text);
  cursor: pointer;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.14);
  backdrop-filter: blur(14px);

  &:hover {
    background: var(--accent-soft);
  }
`;

const PagedViewport = styled.main`
  position: relative;
  overflow: hidden;
`;

const FloatingPager = styled.div`
  position: fixed;
  left: 50%;
  bottom: 1rem;
  z-index: 25;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 78%, transparent);
  padding: 0.4rem;
  transform: translateX(-50%);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.16);
  backdrop-filter: blur(14px);

  &[data-position="corner"] {
    right: 1.25rem;
    left: auto;
    bottom: 1.25rem;
    transform: none;
    background: var(--panel);
  }

  button {
    display: inline-grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--app-bg);
    color: var(--text);
    cursor: pointer;
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.42;
  }

  span {
    min-width: 74px;
    text-align: center;
    color: var(--muted);
    font-size: 0.9rem;
  }

  @media (max-width: 760px) {
    bottom: 0.75rem;
    gap: 0.35rem;
    padding: 0.32rem;

    &[data-position="corner"] {
      right: 50%;
      transform: translateX(50%);
    }

    button {
      width: 32px;
      height: 32px;
    }

    span {
      min-width: 66px;
      font-size: 0.82rem;
    }
  }
`;

const SidePager = styled.div`
  position: fixed;
  inset: 0;
  z-index: 25;
  pointer-events: none;

  button {
    position: fixed;
    top: 50%;
    display: inline-grid;
    width: 46px;
    height: 54px;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: color-mix(in srgb, var(--panel) 72%, transparent);
    color: var(--text);
    cursor: pointer;
    transform: translateY(-50%);
    box-shadow: 0 12px 28px rgba(15, 23, 42, 0.14);
    backdrop-filter: blur(14px);
    pointer-events: auto;
  }

  button[data-side="left"] {
    left: clamp(0.55rem, 2vw, 1.25rem);
  }

  button[data-side="right"] {
    right: clamp(0.55rem, 2vw, 1.25rem);
  }

  button:disabled {
    cursor: not-allowed;
    opacity: 0.38;
  }

  @media (max-width: 760px) {
    button {
      width: 40px;
      height: 48px;
    }
  }
`;

const PageBubble = styled.span`
  position: fixed;
  left: 50%;
  bottom: 0.9rem;
  min-width: 78px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 72%, transparent);
  color: var(--muted);
  padding: 0.52rem 0.7rem;
  text-align: center;
  font-size: 0.86rem;
  transform: translateX(-50%);
  box-shadow: 0 12px 28px rgba(15, 23, 42, 0.12);
  backdrop-filter: blur(14px);
  pointer-events: none;
`;

const ScrollViewport = styled.main`
  height: calc(100vh - var(--reader-topbar-height) - 3px);
  overflow-y: auto;
  scroll-behavior: smooth;
`;

const ScrollPage = styled.section`
  min-height: 76vh;
`;

const PageDivider = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  width: min(780px, calc(100vw - 3rem));
  margin: 0 auto;
  color: var(--muted);
  font-size: 0.82rem;

  @media (max-width: 980px) {
    width: min(660px, calc(100vw - 4rem));
  }

  @media (max-width: 760px) {
    width: calc(100vw - 2.5rem);
  }

  @media (max-width: 640px) {
    width: calc(100vw - 2rem);
  }

  &::before,
  &::after {
    content: "";
    flex: 1;
    height: 1px;
    background: var(--line);
  }
`;
