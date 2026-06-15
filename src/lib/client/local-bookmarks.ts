export type BookmarkRecord = {
  id: string;
  docHash: string;
  docTitle: string;
  page: number;
  pageTitle: string;
  createdAt: string;
};

const BOOKMARKS_KEY = "markpage:bookmarks";

export function listBookmarks(): BookmarkRecord[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(BOOKMARKS_KEY) ?? "[]") as BookmarkRecord[];
    return Array.isArray(parsed) ? parsed.map(normalizeBookmark).sort(sortBookmarks) : [];
  } catch {
    return [];
  }
}

export function listBookmarksForDocument(docHash: string) {
  return listBookmarks().filter((bookmark) => bookmark.docHash === docHash);
}

export function isBookmarked(docHash: string, page: number) {
  return listBookmarks().some((bookmark) => bookmark.docHash === docHash && bookmark.page === page);
}

export function toggleBookmark(input: Omit<BookmarkRecord, "id" | "createdAt">) {
  const current = listBookmarks();
  const existing = current.find((bookmark) => bookmark.docHash === input.docHash && bookmark.page === input.page);
  const next = existing
    ? current.filter((bookmark) => bookmark.id !== existing.id)
    : [
        {
          ...input,
          id: `${input.docHash}-${input.page}`,
          createdAt: new Date().toISOString()
        },
        ...current
      ];

  window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  return next.sort(sortBookmarks);
}

export function removeBookmarksForDocument(docHash: string) {
  const next = listBookmarks().filter((bookmark) => bookmark.docHash !== docHash);
  window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  return next.sort(sortBookmarks);
}

function normalizeBookmark(bookmark: BookmarkRecord): BookmarkRecord {
  return {
    id: bookmark.id || `${bookmark.docHash}-${bookmark.page}`,
    docHash: bookmark.docHash,
    docTitle: bookmark.docTitle,
    page: Math.max(1, Number(bookmark.page) || 1),
    pageTitle: bookmark.pageTitle || bookmark.docTitle,
    createdAt: bookmark.createdAt || new Date().toISOString()
  };
}

function sortBookmarks(left: BookmarkRecord, right: BookmarkRecord) {
  return Date.parse(right.createdAt) - Date.parse(left.createdAt);
}
