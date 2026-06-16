"use client";

import styled from "@emotion/styled";
import { Loader2 } from "lucide-react";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { getCopy } from "@/lib/client/i18n";
import {
  isBookmarked,
  listBookmarks,
  removeBookmarksForDocument,
  toggleBookmark,
  type BookmarkRecord
} from "@/lib/client/local-bookmarks";
import { flushSyncQueue, enqueueSyncEvent } from "@/lib/client/sync-queue";
import {
  deleteLocalDocument,
  getLocalDocument,
  listLocalRecentDocuments,
  normalizeGroupName,
  saveLocalDocument,
  updateLocalDocumentMeta,
  updateLocalProgress
} from "@/lib/client/local-doc-store";
import {
  clearLocalHighlights,
  loadLocalHighlights,
  removeLocalHighlight,
  saveLocalHighlights
} from "@/lib/client/local-highlights";
import { clearDocumentNotes } from "@/lib/client/local-notes";
import { loadSettings, saveSettings, type ReaderSettings, defaultSettings } from "@/lib/client/settings";
import { mergeRecentDocuments, type RecentDocumentCard } from "@/lib/client/recent";
import { MAX_MARKDOWN_FILE_SIZE, readMarkdownFile, validateMarkdownFile } from "@/lib/client/file-validation";
import { sha256File, sha256Text } from "@/lib/client/hash";
import type { HighlightColor, HighlightRecord, HighlightRange } from "@/lib/highlights/types";
import { paginateBlocks } from "@/lib/markdown/paginate";
import { parseMarkdownBlocks } from "@/lib/markdown/parse";
import type { MarkdownBlock } from "@/lib/markdown/types";

import { BlockMeasurer } from "./BlockMeasurer";
import { BookmarksPanel } from "./BookmarksPanel";
import { DocumentMetaDialog } from "./DocumentMetaDialog";
import { HomeScreen } from "./HomeScreen";
import { NotesDrawer } from "./NotesDrawer";
import { ReaderToolsDrawer, type ReaderToolsTab } from "./ReaderToolsDrawer";
import { SettingsDrawer } from "./SettingsDrawer";
import { ViewerScreen } from "./ViewerScreen";

type ActiveDocument = {
  hash: string;
  title: string;
  displayTitle?: string;
  groupName?: string;
  markdown: string;
  serverId?: string;
  totalPages?: number;
  lastScrollRatio?: number;
  restorePage?: number;
};

type ServerDocumentResponse = {
  document: {
    id: string;
    hash: string;
    title?: string | null;
    totalPages?: number | null;
  };
};

export function MarkPageApp() {
  const { status } = useSession();
  const [mounted, setMounted] = useState(false);
  const [settings, setSettings] = useState<ReaderSettings>(defaultSettings);
  const text = getCopy(settings.language);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [readerToolsOpen, setReaderToolsOpen] = useState(false);
  const [readerToolsTab, setReaderToolsTab] = useState<ReaderToolsTab>("outline");
  const [noteFocusRequest, setNoteFocusRequest] = useState<{ id: string; tick: number } | null>(null);
  const [editingDocument, setEditingDocument] = useState<{
    hash: string;
    title: string;
    displayTitle?: string;
    groupName?: string;
  } | null>(null);
  const [activeDocument, setActiveDocument] = useState<ActiveDocument | null>(null);
  const [blocks, setBlocks] = useState<MarkdownBlock[]>([]);
  const [blockHeights, setBlockHeights] = useState<Record<string, number>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [viewportHeight, setViewportHeight] = useState(800);
  const [highlights, setHighlights] = useState<HighlightRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [recentDocuments, setRecentDocuments] = useState<RecentDocumentCard[]>([]);
  const [notice, setNotice] = useState<string>();
  const [loadingLabel, setLoadingLabel] = useState<string>();
  const progressSyncTimerRef = useRef<number | null>(null);
  const scrollRatioRef = useRef(0);

  useEffect(() => {
    const loadedSettings = loadSettings();
    setSettings(loadedSettings);
    setViewportHeight(window.innerHeight);
    document.documentElement.dataset.theme = loadedSettings.theme;
    document.documentElement.lang = loadedSettings.language;
    setBookmarks(listBookmarks());
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    saveSettings(settings);
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.lang = settings.language;
  }, [mounted, settings]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mounted]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      setNotesOpen(false);
      setSettingsOpen(false);
      setBookmarksOpen(false);
      setReaderToolsOpen(false);
      setEditingDocument(null);
      window.getSelection()?.removeAllRanges();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mounted]);

  const paginationHeight = useMemo(() => {
    const reservedChrome = settings.viewMode === "paged" ? 156 : 124;
    return Math.max(360, viewportHeight - reservedChrome);
  }, [settings.viewMode, viewportHeight]);

  const pages = useMemo(
    () =>
      paginateBlocks(blocks, {
        viewportHeight: paginationHeight,
        blockHeights,
        fontSize: settings.fontSize
      }),
    [blockHeights, blocks, paginationHeight, settings.fontSize]
  );

  const refreshRecentDocuments = useCallback(async () => {
    const localDocs = (await listLocalRecentDocuments()).map((document) => ({
      ...document,
      id: undefined,
      totalPages: document.totalPages ?? null
    }));
    let serverDocs: RecentDocumentCard[] = [];

    if (status === "authenticated") {
      try {
        const response = await fetch("/api/documents");
        if (response.ok) {
          const data = await response.json();
          serverDocs = (data.documents ?? []).map((document: RecentDocumentCard) => ({
            ...document,
            hasLocalSource: false
          }));
        }
      } catch {
        setNotice(text.recentLoadFailed);
      }
    }

    setRecentDocuments(mergeRecentDocuments(serverDocs, localDocs));
  }, [status, text.recentLoadFailed]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    refreshRecentDocuments();
  }, [mounted, refreshRecentDocuments]);

  useEffect(() => {
    if (!mounted || status !== "authenticated") {
      return;
    }

    const flush = () => {
      flushSyncQueue()
        .then((count) => {
          if (count > 0) {
            setNotice(`${text.syncedOffline} (${count})`);
          }
        })
        .catch(() => undefined);
    };

    window.addEventListener("online", flush);
    flush();
    return () => window.removeEventListener("online", flush);
  }, [mounted, status, text.syncedOffline]);

  useEffect(() => {
    if (!mounted || !activeDocument || pages.length === activeDocument.totalPages) {
      return;
    }

    setActiveDocument((current) => (current ? { ...current, totalPages: pages.length } : current));
    saveLocalDocument({
      hash: activeDocument.hash,
      title: activeDocument.title,
      displayTitle: activeDocument.displayTitle,
      groupName: activeDocument.groupName,
      markdown: activeDocument.markdown,
      totalPages: pages.length,
      lastPage: currentPage,
      lastScrollRatio: scrollRatioRef.current,
      updatedAt: new Date().toISOString()
    });

    if (activeDocument.serverId && status === "authenticated") {
      fetch(`/api/documents/${activeDocument.serverId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totalPages: pages.length, viewMode: settings.viewMode })
      }).catch(() => undefined);
    }
  }, [activeDocument, currentPage, mounted, pages.length, settings.viewMode, status]);

  const persistReadingProgress = useCallback(
    (documentToSave: ActiveDocument, pageToSave: number, totalPagesToSave: number, scrollRatioToSave = 0) => {
      const serverId = documentToSave.serverId;
      const lastPage = Math.min(pageToSave, Math.max(totalPagesToSave, 1));

      updateLocalProgress(documentToSave.hash, lastPage, totalPagesToSave, scrollRatioToSave).catch(() => undefined);

      if (serverId && status === "authenticated") {
        fetch(`/api/history/${serverId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lastPage })
        }).catch(() =>
          enqueueSyncEvent({
            type: "history:update",
            payload: { docId: serverId, lastPage }
          })
        );
      }
    },
    [status]
  );

  useEffect(() => {
    if (!mounted || !activeDocument) {
      return;
    }

    if (progressSyncTimerRef.current) {
      window.clearTimeout(progressSyncTimerRef.current);
    }

    const documentToSave = activeDocument;
    const pageToSave = currentPage;
    const totalPagesToSave = pages.length;
    const scrollRatioToSave = scrollRatioRef.current;
    progressSyncTimerRef.current = window.setTimeout(() => {
      persistReadingProgress(documentToSave, pageToSave, totalPagesToSave, scrollRatioToSave);
      progressSyncTimerRef.current = null;
    }, 700);

    return () => {
      if (progressSyncTimerRef.current) {
        window.clearTimeout(progressSyncTimerRef.current);
        progressSyncTimerRef.current = null;
      }
    };
  }, [activeDocument, currentPage, mounted, pages.length, persistReadingProgress]);

  useEffect(() => {
    if (mounted && currentPage > pages.length) {
      setCurrentPage(Math.max(pages.length, 1));
    }
  }, [currentPage, mounted, pages.length]);

  const registerDocument = useCallback(
    async (hash: string, title: string, totalPages: number): Promise<string | undefined> => {
      if (status !== "authenticated") {
        return undefined;
      }

      const response = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hash,
          title,
          totalPages,
          viewMode: settings.viewMode
        })
      });

      if (!response.ok) {
        throw new Error("Document registration failed");
      }

      const data = (await response.json()) as ServerDocumentResponse;
      return data.document.id;
    },
    [settings.viewMode, status]
  );

  const loadServerHighlights = useCallback(async (serverId: string): Promise<HighlightRecord[]> => {
    const response = await fetch(`/api/highlights/${serverId}`);
    if (!response.ok) {
      return [];
    }

    const data = await response.json();
    return (data.highlights ?? []).map((highlight: HighlightRecord) => ({
      ...highlight,
      color: normalizeHighlightColor(highlight.color)
    }));
  }, []);

  const runWithLoading = useCallback(async (label: string, task: () => Promise<void>) => {
    flushSync(() => setLoadingLabel(label));
    await waitForPaint();
    await wait(220);

    try {
      await task();
    } finally {
      await wait(3000);
      setLoadingLabel(undefined);
    }
  }, []);

  const openMarkdown = useCallback(
    async (input: {
      hash: string;
      title: string;
      markdown: string;
      serverId?: string;
      lastPage?: number;
      lastScrollRatio?: number;
    }) => {
      const parsedBlocks = parseMarkdownBlocks(input.markdown);
      const existingLocalDocument = await getLocalDocument(input.hash);
      const lastScrollRatio = input.lastScrollRatio ?? existingLocalDocument?.lastScrollRatio ?? 0;
      const estimatedPages = paginateBlocks(parsedBlocks, {
        viewportHeight: paginationHeight,
        fontSize: settings.fontSize
      });
      let serverId = input.serverId;

      if (!serverId && status === "authenticated") {
        try {
          serverId = await registerDocument(input.hash, input.title, estimatedPages.length);
        } catch {
          setNotice(text.openedLocally);
        }
      }

      await saveLocalDocument({
        hash: input.hash,
        title: input.title,
        displayTitle: existingLocalDocument?.displayTitle,
        groupName: existingLocalDocument?.groupName,
        markdown: input.markdown,
        totalPages: estimatedPages.length,
        lastPage: input.lastPage ?? 1,
        lastScrollRatio,
        updatedAt: new Date().toISOString()
      });

      scrollRatioRef.current = lastScrollRatio;
      setBlocks(parsedBlocks);
      setBlockHeights({});
      setReaderToolsOpen(false);
      setNoteFocusRequest(null);
      setActiveDocument({
        hash: input.hash,
        title: input.title,
        displayTitle: existingLocalDocument?.displayTitle,
        groupName: existingLocalDocument?.groupName,
        markdown: input.markdown,
        serverId,
        totalPages: estimatedPages.length,
        lastScrollRatio,
        restorePage: input.lastPage ?? 1
      });
      setCurrentPage(Math.min(input.lastPage ?? 1, Math.max(estimatedPages.length, 1)));

      if (serverId && status === "authenticated") {
        setHighlights(await loadServerHighlights(serverId));
      } else {
        setHighlights(loadLocalHighlights(input.hash));
      }

      setNotice(undefined);
      refreshRecentDocuments();
    },
    [loadServerHighlights, paginationHeight, refreshRecentDocuments, registerDocument, settings.fontSize, status, text.openedLocally]
  );

  const handleFile = useCallback(
    async (file: File) => {
      const validation = validateMarkdownFile(file);
      if (!validation.ok) {
        setNotice(validation.reason === "fileTooLarge" ? text.fileTooLarge : text.unsupportedFile);
        return;
      }

      await runWithLoading(text.loadingDocument, async () => {
        try {
          const [markdown, hash] = await Promise.all([readMarkdownFile(file), sha256File(file)]);
          const title = file.name.replace(/\.(md|markdown)$/i, "");
          await openMarkdown({ hash, title, markdown, lastPage: 1 });
        } catch {
          setNotice(text.utf8Only);
        }
      });
    },
    [openMarkdown, runWithLoading, text.fileTooLarge, text.loadingDocument, text.unsupportedFile, text.utf8Only]
  );

  const handlePasteMarkdown = useCallback(
    async (rawMarkdown: string) => {
      const markdown = rawMarkdown.trim();
      if (!markdown) {
        return;
      }

      if (new TextEncoder().encode(markdown).byteLength > MAX_MARKDOWN_FILE_SIZE) {
        setNotice(text.fileTooLarge);
        return;
      }

      await runWithLoading(text.loadingDocument, async () => {
        const hash = await sha256Text(markdown);
        await openMarkdown({
          hash,
          title: titleFromMarkdown(markdown, text.untitled),
          markdown,
          lastPage: 1
        });
      });
    },
    [openMarkdown, runWithLoading, text.fileTooLarge, text.loadingDocument, text.untitled]
  );

  const handleOpenRecent = useCallback(
    async (document: RecentDocumentCard) => {
      await runWithLoading(text.loadingDocument, async () => {
        const local = await getLocalDocument(document.hash);

        if (!local) {
          setNotice(text.reuploadNeeded);
          return;
        }

        await openMarkdown({
          hash: local.hash,
          title: document.title || local.title,
          markdown: local.markdown,
          serverId: document.id,
          lastPage: document.lastPage || local.lastPage,
          lastScrollRatio: document.lastScrollRatio ?? local.lastScrollRatio ?? 0
        });
      });
    },
    [openMarkdown, runWithLoading, text.loadingDocument, text.reuploadNeeded]
  );

  const handleCreateHighlight = useCallback(
    async (page: number, range: HighlightRange, color: HighlightColor) => {
      const overlappingHighlights = highlights.filter((highlight) => highlightOverlapsRange(highlight, page, range));
      const deleteOverlappingServerHighlights = () => {
        if (!activeDocument?.serverId || status !== "authenticated") {
          return;
        }
        const serverId = activeDocument.serverId;

        overlappingHighlights
          .filter((highlight) => !highlight.id.startsWith("local-"))
          .forEach((highlight) => {
            fetch(`/api/highlights/${highlight.id}`, {
              method: "DELETE"
            }).catch(() =>
              enqueueSyncEvent({
                type: "highlight:delete",
                payload: {
                  id: highlight.id,
                  docId: serverId
                }
              })
            );
          });
      };

      if (!activeDocument?.serverId || status !== "authenticated") {
        const localHighlight: HighlightRecord = {
          id: `local-${crypto.randomUUID()}`,
          docId: activeDocument?.hash ?? "local",
          page,
          range,
          color,
          pending: true,
          createdAt: new Date().toISOString()
        };

        setHighlights((current) => {
          const next = current.filter((highlight) => !highlightOverlapsRange(highlight, page, range)).concat(localHighlight);
          if (activeDocument) {
            saveLocalHighlights(activeDocument.hash, next);
          }
          return next;
        });
        deleteOverlappingServerHighlights();
        setNotice(text.localHighlightSaved);
        return;
      }

      const optimistic: HighlightRecord = {
        id: `local-${crypto.randomUUID()}`,
        docId: activeDocument.serverId,
        page,
        range,
        color,
        pending: true,
        createdAt: new Date().toISOString()
      };

      setHighlights((current) => {
        const next = current.filter((highlight) => !highlightOverlapsRange(highlight, page, range)).concat(optimistic);
        saveLocalHighlights(activeDocument.hash, next);
        return next;
      });
      deleteOverlappingServerHighlights();

      try {
        const response = await fetch("/api/highlights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            docId: activeDocument.serverId,
            page,
            range,
            color
          })
        });

        if (!response.ok) {
          throw new Error("Highlight save failed");
        }

        const data = await response.json();
        const saved: HighlightRecord = {
          id: data.highlight.id,
          docId: data.highlight.docId,
          page: data.highlight.page,
          range: {
            startNodePath: data.highlight.startNodePath,
            startOffset: data.highlight.startOffset,
            endNodePath: data.highlight.endNodePath,
            endOffset: data.highlight.endOffset
          },
          color: normalizeHighlightColor(data.highlight.color),
          createdAt: data.highlight.createdAt
        };

        setHighlights((current) => {
          const next = current.map((item) => (item.id === optimistic.id ? saved : item));
          saveLocalHighlights(activeDocument.hash, next);
          return next;
        });
      } catch {
        enqueueSyncEvent({
          type: "highlight:create",
          payload: optimistic
        });
        setNotice(text.highlightQueued);
      }
    },
    [activeDocument, highlights, status, text.highlightQueued, text.localHighlightSaved]
  );

  const handleDeleteHighlight = useCallback(
    (highlightId: string) => {
      if (!activeDocument) {
        return;
      }

      const documentHash = activeDocument.hash;
      const serverId = activeDocument.serverId;

      setHighlights((current) => {
        const next = current.filter((item) => item.id !== highlightId);
        saveLocalHighlights(documentHash, next);
        return next;
      });
      removeLocalHighlight(documentHash, highlightId);

      if (!serverId || status !== "authenticated" || highlightId.startsWith("local-")) {
        return;
      }

      fetch(`/api/highlights/${highlightId}`, {
        method: "DELETE"
      }).catch(() =>
        enqueueSyncEvent({
          type: "highlight:delete",
          payload: {
            id: highlightId,
            docId: serverId
          }
        })
      );
    },
    [activeDocument, status]
  );

  const handleSettingsChange = (next: ReaderSettings) => {
    if (next.fontSize !== settings.fontSize) {
      setBlockHeights({});
    }

    setSettings(next);
    saveSettings(next);
    document.documentElement.dataset.theme = next.theme;
    document.documentElement.lang = next.language;
    if (activeDocument?.serverId && status === "authenticated") {
      fetch(`/api/documents/${activeDocument.serverId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ viewMode: next.viewMode })
      }).catch(() => undefined);
    }
  };

  const handlePageChange = (page: number) => {
    scrollRatioRef.current = 0;
    setCurrentPage(page);
  };

  const toggleNotes = () => {
    setReaderToolsOpen(false);
    setBookmarksOpen(false);
    setSettingsOpen(false);
    setNotesOpen((open) => !open);
  };

  const openReaderTools = (tab: ReaderToolsTab = "outline") => {
    setReaderToolsTab(tab);
    setReaderToolsOpen(true);
    setNotesOpen(false);
    setSettingsOpen(false);
    setBookmarksOpen(false);
  };

  const handleReaderToolsPageSelect = (page: number) => {
    handlePageChange(page);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-page-index="${page}"]`)?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
  };

  const handleOpenNoteFromReaderTools = (noteId: string, page: number) => {
    handleReaderToolsPageSelect(page);
    setNotesOpen(true);
    setReaderToolsOpen(false);
    setNoteFocusRequest({ id: noteId, tick: Date.now() });
  };

  const handleToggleBookmark = () => {
    if (!activeDocument) {
      return;
    }

    const page = pages[Math.max(0, currentPage - 1)];
    const next = toggleBookmark({
      docHash: activeDocument.hash,
      docTitle: activeDocumentTitle,
      page: currentPage,
      pageTitle: page?.title || activeDocumentTitle
    });
    setBookmarks(next);
  };

  const handleOpenBookmark = async (bookmark: BookmarkRecord) => {
    await runWithLoading(text.loadingDocument, async () => {
      const local = await getLocalDocument(bookmark.docHash);
      if (!local) {
        setNotice(text.reuploadNeeded);
        return;
      }

      await openMarkdown({
        hash: local.hash,
        title: local.title,
        markdown: local.markdown,
        lastPage: bookmark.page,
        lastScrollRatio: 0
      });
      setBookmarksOpen(false);
    });
  };

  const handleDeleteDocument = async (document: RecentDocumentCard) => {
    if (!window.confirm(text.deleteDocumentConfirm)) {
      return;
    }

    await deleteLocalDocument(document.hash);
    clearLocalHighlights(document.hash);
    clearDocumentNotes(document.hash);
    setBookmarks(removeBookmarksForDocument(document.hash));
    setRecentDocuments((current) => current.filter((item) => item.hash !== document.hash));

    if (activeDocument?.hash === document.hash) {
      setActiveDocument(null);
      setBlocks([]);
      setBlockHeights({});
      setHighlights([]);
      setCurrentPage(1);
      setReaderToolsOpen(false);
      setNoteFocusRequest(null);
    }

    if (document.id && status === "authenticated") {
      await fetch(`/api/documents/${document.id}`, { method: "DELETE" }).catch(() => undefined);
    }

    setNotice(text.documentDeleted);
    await refreshRecentDocuments();
  };

  const handleBackHome = () => {
    if (activeDocument) {
      persistReadingProgress(activeDocument, currentPage, pages.length, scrollRatioRef.current);
    }

    setActiveDocument(null);
    setReaderToolsOpen(false);
    setNoteFocusRequest(null);
    refreshRecentDocuments();
  };

  const handleDocumentMetaSave = async (updates: { displayTitle: string; groupName: string }) => {
    if (!editingDocument) {
      return;
    }

    const updated = await updateLocalDocumentMeta(editingDocument.hash, updates);
    const groupName = normalizeGroupName(updates.groupName);
    const displayTitle = updates.displayTitle.trim() || editingDocument.title;

    if (activeDocument?.hash === editingDocument.hash) {
      setActiveDocument((current) =>
        current
          ? {
              ...current,
              displayTitle,
              groupName
            }
          : current
      );
    }

    if (!updated) {
      setNotice(text.reuploadNeeded);
    }

    setEditingDocument(null);
    await refreshRecentDocuments();
  };

  const activeDocumentTitle = activeDocument?.displayTitle || activeDocument?.title || text.untitled;
  const activeDocumentGroup = activeDocument?.groupName || "Default";
  const shouldMeasureBlocks =
    Boolean(activeDocument) && blocks.length > 0 && Object.keys(blockHeights).length < blocks.length;

  if (!mounted) {
    return (
      <div className="app-loading-shell" aria-label="MarkPage loading">
        <span>MarkPage</span>
      </div>
    );
  }

  return (
    <>
      {activeDocument ? (
        <>
          <ViewerScreen
            title={activeDocumentTitle}
            pages={pages}
            currentPage={currentPage}
            settings={settings}
            highlights={highlights}
            initialScrollRatio={currentPage === activeDocument.restorePage ? activeDocument.lastScrollRatio ?? 0 : 0}
            bookmarked={isBookmarked(activeDocument.hash, currentPage)}
            bookmarkCount={bookmarks.length}
            onPageChange={handlePageChange}
            onScrollRatioChange={(ratio) => {
              scrollRatioRef.current = ratio;
            }}
            onBackHome={handleBackHome}
            onOpenNotes={toggleNotes}
            onOpenBookmarks={() => setBookmarksOpen((open) => !open)}
            onOpenReaderTools={openReaderTools}
            onToggleBookmark={handleToggleBookmark}
            onOpenDocumentEditor={() =>
              setEditingDocument({
                hash: activeDocument.hash,
                title: activeDocument.title,
                displayTitle: activeDocument.displayTitle || activeDocument.title,
                groupName: activeDocumentGroup
              })
            }
            onOpenSettings={() => setSettingsOpen(true)}
            onCreateHighlight={handleCreateHighlight}
            onDeleteHighlight={handleDeleteHighlight}
          />
          <ReaderToolsDrawer
            open={readerToolsOpen}
            activeTab={readerToolsTab}
            language={settings.language}
            blocks={blocks}
            pages={pages}
            currentPage={currentPage}
            highlights={highlights}
            documentHash={activeDocument.hash}
            onTabChange={setReaderToolsTab}
            onPageSelect={handleReaderToolsPageSelect}
            onOpenNote={handleOpenNoteFromReaderTools}
            onClose={() => setReaderToolsOpen(false)}
          />
          {shouldMeasureBlocks ? <BlockMeasurer blocks={blocks} settings={settings} onMeasure={setBlockHeights} /> : null}
        </>
      ) : (
        <HomeScreen
          recentDocuments={recentDocuments}
          bookmarks={bookmarks}
          language={settings.language}
          notice={notice}
          onFile={handleFile}
          onPasteMarkdown={handlePasteMarkdown}
          onOpenRecent={handleOpenRecent}
          onOpenBookmark={handleOpenBookmark}
          onOpenNotes={toggleNotes}
          onOpenSettings={() => setSettingsOpen(true)}
          onDeleteDocument={handleDeleteDocument}
          onEditDocument={(document) =>
            setEditingDocument({
              hash: document.hash,
              title: document.title,
              displayTitle: document.displayTitle || document.title,
              groupName: document.groupName || "Default"
            })
          }
        />
      )}

      <SettingsDrawer open={settingsOpen} settings={settings} onChange={handleSettingsChange} onClose={() => setSettingsOpen(false)} />
      <NotesDrawer
        open={notesOpen}
        language={settings.language}
        documentHash={activeDocument?.hash}
        documentTitle={activeDocumentTitle}
        currentPage={currentPage}
        totalPages={pages.length}
        focusNoteId={noteFocusRequest?.id}
        focusNoteTick={noteFocusRequest?.tick}
        onClose={() => setNotesOpen(false)}
      />
      <BookmarksPanel
        open={bookmarksOpen}
        language={settings.language}
        bookmarks={bookmarks}
        onOpen={handleOpenBookmark}
        onClose={() => setBookmarksOpen(false)}
      />
      <DocumentMetaDialog
        open={Boolean(editingDocument)}
        language={settings.language}
        title={editingDocument?.displayTitle || editingDocument?.title || ""}
        groupName={editingDocument?.groupName || "Default"}
        onClose={() => setEditingDocument(null)}
        onSave={handleDocumentMetaSave}
      />
      {loadingLabel ? (
        <AppLoadingOverlay>
          <AppLoadingPanel>
            <Loader2 size={24} />
            <strong>{loadingLabel}</strong>
            <span>{text.loadingDocumentHint}</span>
          </AppLoadingPanel>
        </AppLoadingOverlay>
      ) : null}
    </>
  );
}

function normalizeHighlightColor(value: unknown): HighlightColor {
  return value === "green" || value === "blue" || value === "red" ? value : "yellow";
}

function highlightOverlapsRange(highlight: HighlightRecord, page: number, range: HighlightRange) {
  return (
    highlight.page === page &&
    highlight.range.startOffset < range.endOffset &&
    range.startOffset < highlight.range.endOffset
  );
}

function titleFromMarkdown(markdown: string, fallback: string) {
  const heading = markdown
    .split(/\r?\n/)
    .map((line) => line.match(/^#{1,2}\s+(.+)$/)?.[1]?.trim())
    .find(Boolean);

  return heading || fallback || "Pasted Markdown";
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });
}

const AppLoadingOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, var(--app-bg) 82%, transparent);
  backdrop-filter: blur(10px);
  padding: 1rem;
`;

const AppLoadingPanel = styled.div`
  display: grid;
  justify-items: center;
  gap: 0.45rem;
  width: min(320px, 100%);
  border: 1px solid var(--line);
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 94%, transparent);
  color: var(--text);
  padding: 1.1rem;
  box-shadow: 0 22px 56px rgba(15, 23, 42, 0.18);

  svg {
    color: var(--accent);
    animation: app-loading-spin 900ms linear infinite;
  }

  span {
    color: var(--muted);
    font-size: 0.86rem;
    text-align: center;
  }

  @keyframes app-loading-spin {
    to {
      transform: rotate(360deg);
    }
  }
`;
