"use client";

import styled from "@emotion/styled";
import { useEffect, useMemo, useRef } from "react";

import type { ReaderSettings } from "@/lib/client/settings";
import type { HighlightRecord } from "@/lib/highlights/types";
import type { MarkdownPage } from "@/lib/markdown/types";

import { MarkdownContent } from "./MarkdownContent";

type PrintExportDocumentProps = {
  title: string;
  pages: MarkdownPage[];
  highlights: HighlightRecord[];
  settings: ReaderSettings;
  printRequestId: number;
};

type TextSegment = {
  start: number;
  end: number;
  color: HighlightRecord["color"];
};

export function PrintExportDocument({
  title,
  pages,
  highlights,
  settings,
  printRequestId
}: PrintExportDocumentProps) {
  const pageRefs = useRef(new Map<number, HTMLElement>());
  const highlightsByPage = useMemo(() => {
    const grouped = new Map<number, HighlightRecord[]>();
    highlights.forEach((highlight) => {
      grouped.set(highlight.page, [...(grouped.get(highlight.page) ?? []), highlight]);
    });
    return grouped;
  }, [highlights]);

  useEffect(() => {
    if (printRequestId <= 0) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      document.documentElement.dataset.printExport = "true";
      pageRefs.current.forEach((element, pageIndex) => {
        applyInlineHighlights(element, highlightsByPage.get(pageIndex) ?? []);
      });

      window.setTimeout(() => window.print(), 80);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [highlightsByPage, printRequestId]);

  useEffect(() => {
    const clearPrintMode = () => {
      delete document.documentElement.dataset.printExport;
    };

    window.addEventListener("afterprint", clearPrintMode);
    return () => {
      window.removeEventListener("afterprint", clearPrintMode);
      clearPrintMode();
    };
  }, []);

  return (
    <PrintRoot className="print-export-root" aria-hidden={printRequestId <= 0}>
      {pages.map((page) => (
        <PrintPage key={`${printRequestId}-${page.index}`}>
          <PrintHeader>
            <strong>{title}</strong>
            <span>{page.title}</span>
          </PrintHeader>
          <PrintContent
            ref={(element) => {
              if (element) {
                pageRefs.current.set(page.index, element);
              } else {
                pageRefs.current.delete(page.index);
              }
            }}
            className="markdown-body"
            style={{ fontSize: settings.fontSize }}
          >
            <MarkdownContent markdown={page.markdown} theme="light" />
          </PrintContent>
          <PrintFooter>
            {page.index} / {pages.length}
          </PrintFooter>
        </PrintPage>
      ))}
    </PrintRoot>
  );
}

function applyInlineHighlights(container: HTMLElement, highlights: HighlightRecord[]) {
  if (highlights.length === 0) {
    return;
  }

  const textNodes = collectTextNodes(container);
  let cursor = 0;

  textNodes.forEach((node) => {
    const text = node.textContent ?? "";
    const nodeStart = cursor;
    const nodeEnd = cursor + text.length;
    cursor = nodeEnd;

    const segments = highlights
      .filter((highlight) => highlight.range.startOffset < nodeEnd && highlight.range.endOffset > nodeStart)
      .map((highlight) => ({
        start: Math.max(0, highlight.range.startOffset - nodeStart),
        end: Math.min(text.length, highlight.range.endOffset - nodeStart),
        color: highlight.color
      }))
      .filter((segment) => segment.end > segment.start)
      .sort((left, right) => left.start - right.start);

    if (segments.length === 0) {
      return;
    }

    node.replaceWith(createHighlightedFragment(text, segments));
  });
}

function collectTextNodes(container: HTMLElement) {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.textContent) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes: Text[] = [];

  while (walker.nextNode()) {
    nodes.push(walker.currentNode as Text);
  }

  return nodes;
}

function createHighlightedFragment(text: string, segments: TextSegment[]) {
  const fragment = document.createDocumentFragment();
  let cursor = 0;

  segments.forEach((segment) => {
    const start = Math.max(cursor, segment.start);
    const end = Math.max(start, segment.end);

    if (start > cursor) {
      fragment.append(document.createTextNode(text.slice(cursor, start)));
    }

    const mark = document.createElement("mark");
    mark.className = `print-highlight print-highlight-${segment.color}`;
    mark.textContent = text.slice(start, end);
    fragment.append(mark);
    cursor = end;
  });

  if (cursor < text.length) {
    fragment.append(document.createTextNode(text.slice(cursor)));
  }

  return fragment;
}

const PrintRoot = styled.div`
  position: fixed;
  top: 0;
  left: -200vw;
  width: 794px;
  min-height: 100vh;
  overflow: hidden;
  background: white;
  color: #111318;
  pointer-events: none;
`;

const PrintPage = styled.section`
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 100vh;
  background: white;
  color: #111318;
  break-after: page;
  page-break-after: always;
`;

const PrintHeader = styled.header`
  display: grid;
  gap: 0.12rem;
  border-bottom: 1px solid #d7dce5;
  padding: 0 0 0.65rem;

  strong {
    font-size: 0.92rem;
    line-height: 1.35;
  }

  span {
    color: #5d6674;
    font-size: 0.78rem;
    line-height: 1.35;
  }
`;

const PrintContent = styled.article`
  min-width: 0;
  padding: 0.9rem 0 1rem;
  color: #111318;
  line-height: 1.62;

  .code-block-toolbar button {
    display: none;
  }

  .code-block-scroll {
    max-height: none;
    overflow: visible;
  }

  .code-block-shell,
  table,
  blockquote {
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .print-highlight {
    border-radius: 3px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    color: #071015;
    padding: 0 0.08rem;
  }

  .print-highlight-yellow {
    background: rgba(255, 213, 74, 0.72);
  }

  .print-highlight-green {
    background: rgba(96, 211, 148, 0.58);
  }

  .print-highlight-blue {
    background: rgba(94, 177, 255, 0.58);
  }

  .print-highlight-red {
    background: rgba(255, 107, 107, 0.58);
  }
`;

const PrintFooter = styled.footer`
  border-top: 1px solid #d7dce5;
  color: #5d6674;
  padding: 0.45rem 0 0;
  text-align: right;
  font-size: 0.75rem;
`;
