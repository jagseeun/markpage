"use client";

import { useEffect, useRef } from "react";

import type { ReaderSettings } from "@/lib/client/settings";
import type { MarkdownBlock } from "@/lib/markdown/types";

import { MarkdownContent } from "./MarkdownContent";

type BlockMeasurerProps = {
  blocks: MarkdownBlock[];
  settings: ReaderSettings;
  onMeasure: (heights: Record<string, number>) => void;
};

export function BlockMeasurer({ blocks, settings, onMeasure }: BlockMeasurerProps) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) {
      return;
    }

    const frame = window.requestAnimationFrame(() => {
      const heights: Record<string, number> = {};
      root.querySelectorAll<HTMLElement>("[data-block-id]").forEach((element) => {
        heights[element.dataset.blockId ?? ""] = element.offsetHeight;
      });
      onMeasure(heights);
    });

    return () => window.cancelAnimationFrame(frame);
  }, [blocks, settings.fontSize, settings.theme, onMeasure]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="markdown-body block-measurer"
      style={{ fontSize: settings.fontSize }}
    >
      {blocks.map((block) => (
        <div key={block.id} data-block-id={block.id}>
          <MarkdownContent markdown={block.raw} theme={settings.theme} />
        </div>
      ))}
    </div>
  );
}
