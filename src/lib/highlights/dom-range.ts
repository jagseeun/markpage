import type { HighlightColor, HighlightRecord, HighlightRange } from "./types";

const colorMap: Record<HighlightColor, string> = {
  yellow: "rgba(255, 213, 74, 0.62)",
  green: "rgba(96, 211, 148, 0.46)",
  blue: "rgba(94, 177, 255, 0.44)",
  red: "rgba(255, 107, 107, 0.42)"
};
const colors: HighlightColor[] = ["yellow", "green", "blue", "red"];
const scopeByContainer = new WeakMap<HTMLElement, string>();
const rangesByScope = new Map<string, Record<HighlightColor, Range[]>>();
const HIT_SLOP_PX = 6;
let nextScopeId = 1;

export function selectionToPageRange(container: HTMLElement, page: number): HighlightRange | null {
  const selection = window.getSelection();

  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const selectedRange = selection.getRangeAt(0);

  if (!container.contains(selectedRange.commonAncestorContainer)) {
    return null;
  }

  const startOffset = textOffset(container, selectedRange.startContainer, selectedRange.startOffset);
  const endOffset = textOffset(container, selectedRange.endContainer, selectedRange.endOffset);

  if (startOffset === null || endOffset === null || startOffset === endOffset) {
    return null;
  }

  return {
    startNodePath: `page[${page}]/text()`,
    startOffset: Math.min(startOffset, endOffset),
    endNodePath: `page[${page}]/text()`,
    endOffset: Math.max(startOffset, endOffset)
  };
}

export function applyDomHighlights(container: HTMLElement, highlights: HighlightRecord[]) {
  const scope = getContainerScope(container);
  const scopedRanges = emptyRangesByColor();

  highlights.forEach((highlight) => {
    if (highlight.range.endOffset <= highlight.range.startOffset) {
      return;
    }

    const ranges = rangesForTextRange(container, highlight.range.startOffset, highlight.range.endOffset);
    scopedRanges[highlight.color].push(...ranges);
  });

  rangesByScope.set(scope, scopedRanges);
  syncCssHighlights();
}

export function clearDomHighlights(container: HTMLElement) {
  const scope = scopeByContainer.get(container);
  if (!scope) {
    return;
  }

  rangesByScope.delete(scope);
  syncCssHighlights();
}

export function highlightAtPoint(
  container: HTMLElement,
  highlights: HighlightRecord[],
  x: number,
  y: number
): HighlightRecord | null {
  for (let index = highlights.length - 1; index >= 0; index -= 1) {
    const highlight = highlights[index];
    const ranges = rangesForTextRange(container, highlight.range.startOffset, highlight.range.endOffset);
    if (ranges.some((range) => rangeContainsPoint(range, x, y))) {
      return highlight;
    }
  }

  return null;
}

function textOffset(container: HTMLElement, node: Node, offset: number): number | null {
  const range = document.createRange();
  range.selectNodeContents(container);

  try {
    range.setEnd(node, offset);
  } catch {
    return null;
  }

  return range.toString().length;
}

function rangesForTextRange(container: HTMLElement, startOffset: number, endOffset: number): Range[] {
  let cursor = 0;
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.textContent) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  const textNodes: Text[] = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode as Text);
  }

  const ranges: Range[] = [];
  textNodes.forEach((node) => {
    const text = node.textContent ?? "";
    const nextCursor = cursor + text.length;
    const start = Math.max(startOffset, cursor);
    const end = Math.min(endOffset, nextCursor);

    if (start < end) {
      const localStart = start - cursor;
      const localEnd = end - cursor;
      const range = document.createRange();
      range.setStart(node, localStart);
      range.setEnd(node, localEnd);
      ranges.push(range);
    }

    cursor = nextCursor;
  });

  return ranges;
}

function emptyRangesByColor(): Record<HighlightColor, Range[]> {
  return {
    yellow: [],
    green: [],
    blue: [],
    red: []
  };
}

function getContainerScope(container: HTMLElement) {
  const existing = scopeByContainer.get(container);
  if (existing) {
    return existing;
  }

  const next = `scope-${nextScopeId}`;
  nextScopeId += 1;
  scopeByContainer.set(container, next);
  return next;
}

function syncCssHighlights() {
  const registry = getHighlightRegistry();
  const HighlightConstructor = getHighlightConstructor();
  if (!registry || !HighlightConstructor) {
    return;
  }

  colors.forEach((color) => {
    const ranges = Array.from(rangesByScope.values()).flatMap((scopedRanges) => scopedRanges[color]);
    registry.set(`markpage-${color}`, new HighlightConstructor(...ranges));
  });
}

function getHighlightRegistry(): HighlightRegistry | null {
  const maybeCss = window.CSS as unknown as { highlights?: HighlightRegistry };
  return maybeCss.highlights ?? null;
}

function getHighlightConstructor(): HighlightConstructor | null {
  const maybeWindow = window as Window & { Highlight?: HighlightConstructor };
  return maybeWindow.Highlight ?? null;
}

function rangeContainsPoint(range: Range, x: number, y: number) {
  return Array.from(range.getClientRects()).some(
    (rect) =>
      x >= rect.left - HIT_SLOP_PX &&
      x <= rect.right + HIT_SLOP_PX &&
      y >= rect.top - HIT_SLOP_PX &&
      y <= rect.bottom + HIT_SLOP_PX
  );
}

type HighlightRegistry = {
  set(name: string, highlight: HighlightLike): void;
};

type HighlightConstructor = new (...ranges: Range[]) => HighlightLike;

type HighlightLike = unknown;
