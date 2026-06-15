import type { HighlightRecord } from "@/lib/highlights/types";

export type SyncEvent =
  | {
      type: "highlight:create";
      payload: HighlightRecord;
    }
  | {
      type: "highlight:delete";
      payload: {
        id: string;
        docId: string;
      };
    }
  | {
      type: "history:update";
      payload: {
        docId: string;
        lastPage: number;
      };
    };

const SYNC_KEY = "markpage:sync-queue";

export function loadSyncQueue(): SyncEvent[] {
  try {
    const raw = window.localStorage.getItem(SYNC_KEY);
    return raw ? (JSON.parse(raw) as SyncEvent[]) : [];
  } catch {
    return [];
  }
}

export function enqueueSyncEvent(event: SyncEvent) {
  const queue = loadSyncQueue();
  window.localStorage.setItem(SYNC_KEY, JSON.stringify([...queue, event]));
}

export async function flushSyncQueue(): Promise<number> {
  const queue = loadSyncQueue();

  if (queue.length === 0) {
    return 0;
  }

  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ events: queue })
  });

  if (!response.ok) {
    throw new Error("Sync failed");
  }

  window.localStorage.removeItem(SYNC_KEY);
  return queue.length;
}
