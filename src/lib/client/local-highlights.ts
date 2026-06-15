import type { HighlightRecord } from "@/lib/highlights/types";

const keyForDoc = (docHash: string) => `markpage:highlights:${docHash}`;

export function loadLocalHighlights(docHash: string): HighlightRecord[] {
  try {
    const raw = window.localStorage.getItem(keyForDoc(docHash));
    return raw ? (JSON.parse(raw) as HighlightRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalHighlights(docHash: string, highlights: HighlightRecord[]) {
  window.localStorage.setItem(keyForDoc(docHash), JSON.stringify(highlights));
}

export function upsertLocalHighlight(docHash: string, highlight: HighlightRecord) {
  const highlights = loadLocalHighlights(docHash).filter((item) => item.id !== highlight.id);
  saveLocalHighlights(docHash, [...highlights, highlight]);
}

export function removeLocalHighlight(docHash: string, highlightId: string) {
  saveLocalHighlights(
    docHash,
    loadLocalHighlights(docHash).filter((item) => item.id !== highlightId)
  );
}

export function clearLocalHighlights(docHash: string) {
  window.localStorage.removeItem(keyForDoc(docHash));
}
