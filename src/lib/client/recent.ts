export type RecentDocumentCard = {
  id?: string;
  hash: string;
  title: string;
  displayTitle?: string;
  groupName?: string;
  totalPages?: number | null;
  lastPage: number;
  lastScrollRatio?: number;
  updatedAt: string;
  hasLocalSource: boolean;
};

export function mergeRecentDocuments(
  serverDocs: RecentDocumentCard[],
  localDocs: RecentDocumentCard[]
): RecentDocumentCard[] {
  const byHash = new Map<string, RecentDocumentCard>();

  [...serverDocs, ...localDocs].forEach((doc) => {
    const existing = byHash.get(doc.hash);
    byHash.set(doc.hash, {
      ...existing,
      ...doc,
      id: doc.id ?? existing?.id,
      displayTitle: doc.displayTitle ?? existing?.displayTitle ?? doc.title ?? existing?.title,
      groupName: doc.groupName ?? existing?.groupName ?? "Default",
      hasLocalSource: Boolean(existing?.hasLocalSource || doc.hasLocalSource),
      lastPage: Math.max(doc.lastPage ?? 1, existing?.lastPage ?? 1),
      lastScrollRatio: doc.lastScrollRatio ?? existing?.lastScrollRatio ?? 0,
      updatedAt:
        Date.parse(doc.updatedAt) >= Date.parse(existing?.updatedAt ?? "0") ? doc.updatedAt : existing?.updatedAt ?? doc.updatedAt
    });
  });

  return Array.from(byHash.values())
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 10);
}
