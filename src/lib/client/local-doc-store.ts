export type LocalDocumentRecord = {
  hash: string;
  title: string;
  displayTitle?: string;
  groupName?: string;
  markdown: string;
  totalPages?: number;
  lastPage: number;
  lastScrollRatio?: number;
  updatedAt: string;
};

export type LocalRecentDocument = Omit<LocalDocumentRecord, "markdown"> & {
  hasLocalSource: boolean;
};

const DB_NAME = "markpage";
const STORE_NAME = "documents";
const DB_VERSION = 1;

export async function saveLocalDocument(record: LocalDocumentRecord): Promise<void> {
  const db = await openDatabase();
  await transaction(db, "readwrite", (store) => store.put(record));
}

export async function getLocalDocument(hash: string): Promise<LocalDocumentRecord | null> {
  const db = await openDatabase();
  return transaction<LocalDocumentRecord | null>(db, "readonly", (store) => store.get(hash));
}

export async function deleteLocalDocument(hash: string): Promise<void> {
  const db = await openDatabase();
  await transaction(db, "readwrite", (store) => store.delete(hash));
}

export async function updateLocalProgress(
  hash: string,
  lastPage: number,
  totalPages?: number,
  lastScrollRatio?: number
): Promise<void> {
  const existing = await getLocalDocument(hash);

  if (!existing) {
    return;
  }

  await saveLocalDocument({
    ...existing,
    lastPage,
    lastScrollRatio: normalizeScrollRatio(lastScrollRatio ?? existing.lastScrollRatio),
    totalPages: totalPages ?? existing.totalPages,
    updatedAt: new Date().toISOString()
  });
}

export async function updateLocalDocumentMeta(
  hash: string,
  updates: {
    displayTitle?: string;
    groupName?: string;
  }
): Promise<LocalDocumentRecord | null> {
  const existing = await getLocalDocument(hash);

  if (!existing) {
    return null;
  }

  const next: LocalDocumentRecord = {
    ...existing,
    displayTitle: updates.displayTitle?.trim() || undefined,
    groupName: normalizeGroupName(updates.groupName),
    updatedAt: new Date().toISOString()
  };

  await saveLocalDocument(next);
  return next;
}

export async function listLocalRecentDocuments(): Promise<LocalRecentDocument[]> {
  const db = await openDatabase();
  const records = await transaction<LocalDocumentRecord[]>(db, "readonly", (store) => store.getAll());

  return records
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 10)
    .map(({ markdown: _markdown, ...record }) => ({
      ...record,
      displayTitle: record.displayTitle || record.title,
      groupName: normalizeGroupName(record.groupName),
      lastScrollRatio: normalizeScrollRatio(record.lastScrollRatio),
      hasLocalSource: true
    }));
}

export function normalizeGroupName(groupName?: string) {
  const normalized = groupName?.trim();
  return normalized || "Default";
}

function normalizeScrollRatio(value?: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(Math.max(value ?? 0, 0), 1);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "hash" });
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

function transaction<T>(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | IDBRequest<unknown>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode);
    const store = tx.objectStore(STORE_NAME);
    const request = action(store) as IDBRequest<T>;

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
  });
}
