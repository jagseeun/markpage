import type { MarkdownBlock, MarkdownPage, PaginationOptions } from "./types";

const PAGE_HEIGHT_RATIO = 0.78;
const MAX_H2_SECTIONS_ON_H1_PAGE = 2;
const MAX_CODE_BLOCK_ESTIMATED_HEIGHT = 360;

export function paginateBlocks(blocks: MarkdownBlock[], options: PaginationOptions): MarkdownPage[] {
  const viewportHeight = Math.max(options.viewportHeight || 800, 360);
  const pageHeight = Math.floor(viewportHeight * PAGE_HEIGHT_RATIO);
  const fontSize = options.fontSize ?? 16;
  const pages: MarkdownPage[] = [];
  let current: MarkdownBlock[] = [];
  let currentHeight = 0;
  let currentTitle = "Untitled";

  const pushPage = () => {
    if (current.length === 0) {
      return;
    }

    pages.push({
      index: pages.length + 1,
      title: currentTitle,
      blocks: current,
      markdown: current.map((block) => block.raw).join("\n\n"),
      estimatedHeight: currentHeight
    });
    current = [];
    currentHeight = 0;
  };

  const pushH2SectionPage = (section: MarkdownBlock[], estimatedHeight: number) => {
    if (section.length === 0) {
      return;
    }

    const title = section[0].text || currentTitle;
    currentTitle = title;
    pages.push({
      index: pages.length + 1,
      title,
      blocks: section,
      markdown: section.map((block) => block.raw).join("\n\n"),
      estimatedHeight
    });
  };

  const appendBlock = (block: MarkdownBlock, measuredHeight?: number, nextBlock?: MarkdownBlock, nextMeasuredHeight?: number) => {
    const blockHeight = measuredHeight ?? estimateBlockHeight(block, fontSize);

    if (block.type === "heading" && block.depth === 1) {
      pushPage();
      currentTitle = block.text || currentTitle;
    }

    if (shouldKeepHeadingWithNextBlock(block, currentHeight, blockHeight, pageHeight, nextBlock, nextMeasuredHeight, fontSize)) {
      pushPage();
    }

    if (blockHeight > pageHeight && !block.unbreakable) {
      const fragments = splitOversizedBlock(block, Math.max(pageHeight - 40, 160), blockHeight, fontSize);
      const proportionalFragmentHeight = Math.ceil(blockHeight / Math.max(fragments.length, 1));
      fragments.forEach((fragment) =>
        appendBlock(fragment, Math.max(estimateBlockHeight(fragment, fontSize), proportionalFragmentHeight))
      );
      return;
    }

    if (current.length > 0 && currentHeight + blockHeight > pageHeight) {
      if (isHeadingOnlyPage(current)) {
        current.push(block);
        currentHeight += blockHeight;
        return;
      }

      pushPage();
    }

    current.push(block);
    currentHeight += blockHeight;
  };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];

    if (block.type === "heading" && block.depth === 2) {
      const section: MarkdownBlock[] = [];
      let sectionHeight = 0;

      while (index < blocks.length) {
        const sectionBlock = blocks[index];
        const startsNextSection =
          section.length > 0 &&
          sectionBlock.type === "heading" &&
          (sectionBlock.depth === 1 || sectionBlock.depth === 2);

        if (startsNextSection) {
          index -= 1;
          break;
        }

        section.push(sectionBlock);
        sectionHeight += options.blockHeights?.[sectionBlock.id] ?? estimateBlockHeight(sectionBlock, fontSize);
        index += 1;
      }

      if (shouldAttachH2SectionToH1Page(current, currentHeight, sectionHeight, pageHeight)) {
        current.push(...section);
        currentHeight += sectionHeight;
      } else {
        pushPage();
        pushH2SectionPage(section, sectionHeight);
      }
      continue;
    }

    appendBlock(
      block,
      options.blockHeights?.[block.id],
      blocks[index + 1],
      blocks[index + 1] ? options.blockHeights?.[blocks[index + 1].id] : undefined
    );
  }
  pushPage();

  return pages.length > 0
    ? pages
    : [
        {
          index: 1,
          title: "Untitled",
          blocks: [],
          markdown: "",
          estimatedHeight: 0
        }
      ];
}

function shouldAttachH2SectionToH1Page(
  current: MarkdownBlock[],
  currentHeight: number,
  sectionHeight: number,
  pageHeight: number
) {
  const startsWithH1 = current[0]?.type === "heading" && current[0].depth === 1;
  if (!startsWithH1) {
    return false;
  }

  const h2Count = current.filter((block) => block.type === "heading" && block.depth === 2).length;
  if (h2Count === 0 && current.length === 1) {
    return true;
  }

  if (h2Count === 0) {
    return false;
  }

  return h2Count < MAX_H2_SECTIONS_ON_H1_PAGE && currentHeight + sectionHeight <= pageHeight * 1.15;
}

export function estimateBlockHeight(block: MarkdownBlock, fontSize = 16): number {
  if (block.type === "heading") {
    const depth = block.depth ?? 3;
    return Math.max(42, 72 - depth * 5);
  }

  if (block.type === "code") {
    const fullHeight = Math.max(120, block.raw.split("\n").length * (fontSize + 8) + 56);
    return Math.min(fullHeight, Math.max(MAX_CODE_BLOCK_ESTIMATED_HEIGHT, fontSize * 18));
  }

  if (block.type === "table") {
    return Math.max(120, block.raw.split("\n").length * (fontSize + 12) + 36);
  }

  if (block.type === "list") {
    return Math.max(64, block.raw.split("\n").length * (fontSize + 10) + 24);
  }

  const charactersPerLine = Math.max(56, Math.floor(820 / Math.max(fontSize * 0.55, 8)));
  const lineCount = Math.max(1, Math.ceil(block.text.length / charactersPerLine));
  return lineCount * Math.floor(fontSize * 1.75) + 28;
}

function splitOversizedBlock(
  block: MarkdownBlock,
  targetHeight: number,
  originalHeight: number,
  fontSize: number
): MarkdownBlock[] {
  if (block.type === "list") {
    return splitListBlock(block, targetHeight, fontSize);
  }

  if (block.type === "paragraph" || block.type === "other") {
    return splitTextBlock(block, targetHeight, fontSize, originalHeight);
  }

  if (block.type === "blockquote") {
    return splitBlockquote(block, targetHeight, fontSize, originalHeight);
  }

  return [block];
}

function isHeadingOnlyPage(blocks: MarkdownBlock[]) {
  return blocks.length > 0 && blocks.length <= 2 && blocks.every((block) => block.type === "heading");
}

function shouldKeepHeadingWithNextBlock(
  block: MarkdownBlock,
  currentHeight: number,
  blockHeight: number,
  pageHeight: number,
  nextBlock: MarkdownBlock | undefined,
  nextMeasuredHeight: number | undefined,
  fontSize: number
) {
  if (currentHeight === 0 || block.type !== "heading" || !nextBlock) {
    return false;
  }

  const nextHeight = nextMeasuredHeight ?? estimateBlockHeight(nextBlock, fontSize);
  return currentHeight + blockHeight + Math.min(nextHeight, pageHeight * 0.45) > pageHeight;
}

function splitTextBlock(block: MarkdownBlock, targetHeight: number, fontSize: number, originalHeight: number): MarkdownBlock[] {
  const units = splitIntoReadableUnits(block.raw);
  const minimumChunkCount = Math.max(1, Math.ceil(originalHeight / targetHeight));
  const maxUnitsPerChunk = Math.max(1, Math.floor(units.length / minimumChunkCount));
  const chunks: string[] = [];
  let current = "";
  let currentUnitCount = 0;

  units.forEach((unit) => {
    const candidate = joinText(current, unit);
    const candidateHeight = estimateBlockHeight({ ...block, raw: candidate, text: plainText(candidate) }, fontSize);

    if (current && (candidateHeight > targetHeight || currentUnitCount >= maxUnitsPerChunk)) {
      chunks.push(current);
      current = "";
      currentUnitCount = 0;
    }

    const unitHeight = estimateBlockHeight({ ...block, raw: unit, text: plainText(unit) }, fontSize);
    if (unitHeight > targetHeight) {
      chunks.push(...splitLongUnitByWords(block, unit, targetHeight, fontSize));
      return;
    }

    current = joinText(current, unit);
    currentUnitCount += 1;
  });

  if (current) {
    chunks.push(current);
  }

  return chunks.filter(Boolean).map((raw, index) => ({
    ...block,
    id: `${block.id}-p${index}`,
    raw,
    text: raw.replace(/\s+/g, " ").trim(),
    nodePath: `${block.nodePath}/fragment[${index}]`,
    unbreakable: false
  }));
}

function splitIntoReadableUnits(raw: string): string[] {
  const lineUnits = raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lineUnits.length > 1) {
    return lineUnits;
  }

  return (
    raw
      .replace(/\s+/g, " ")
      .match(/[^.!?]+[.!?]+(?:["')\]]+)?|[^.!?]+$/g)
      ?.map((sentence) => sentence.trim())
      .filter(Boolean) ?? [raw.trim()]
  );
}

function splitLongUnitByWords(block: MarkdownBlock, unit: string, targetHeight: number, fontSize: number): string[] {
  const words = unit.split(/(\s+)/);
  const chunks: string[] = [];
  let current = "";

  words.forEach((word) => {
    const candidate = current + word;
    const candidateHeight = estimateBlockHeight({ ...block, raw: candidate, text: plainText(candidate) }, fontSize);

    if (current.trim() && candidateHeight > targetHeight) {
      chunks.push(current.trim());
      current = word.trimStart();
      return;
    }

    current = candidate;
  });

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

function splitBlockquote(block: MarkdownBlock, targetHeight: number, fontSize: number, originalHeight: number): MarkdownBlock[] {
  const lines = block.raw
    .split("\n")
    .map((line) => line.replace(/^>\s?/, "").trim())
    .filter(Boolean);
  const fragments = splitTextBlock(
    { ...block, type: "paragraph", raw: lines.join(" "), text: lines.join(" ") },
    targetHeight,
    fontSize,
    originalHeight
  );

  return fragments.map((fragment, index) => ({
    ...block,
    id: `${block.id}-quote${index}`,
    raw: fragment.raw
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n"),
    text: fragment.text,
    nodePath: `${block.nodePath}/fragment[${index}]`,
    unbreakable: false
  }));
}

function joinText(left: string, right: string) {
  return left ? `${left} ${right}` : right;
}

function plainText(raw: string) {
  return raw.replace(/\s+/g, " ").trim();
}

function splitListBlock(block: MarkdownBlock, targetHeight: number, fontSize: number): MarkdownBlock[] {
  const lines = block.raw.split("\n");
  const groups: string[] = [];
  let current: string[] = [];

  lines.forEach((line) => {
    const startsItem = /^\s*(?:[-*+]|\d+[.)])\s+/.test(line);
    if (startsItem && current.length > 0) {
      groups.push(current.join("\n"));
      current = [];
    }
    current.push(line);
  });

  if (current.length > 0) {
    groups.push(current.join("\n"));
  }

  const fragments: MarkdownBlock[] = [];
  let bucket: string[] = [];
  let bucketHeight = 0;

  groups.forEach((group) => {
    const groupBlock = {
      ...block,
      raw: group,
      text: group.replace(/\s+/g, " ").trim()
    };
    const height = estimateBlockHeight(groupBlock, fontSize);

    if (bucket.length > 0 && bucketHeight + height > targetHeight) {
      fragments.push(createListFragment(block, bucket, fragments.length));
      bucket = [];
      bucketHeight = 0;
    }

    bucket.push(group);
    bucketHeight += height;
  });

  if (bucket.length > 0) {
    fragments.push(createListFragment(block, bucket, fragments.length));
  }

  return fragments.length > 0 ? fragments : [block];
}

function createListFragment(block: MarkdownBlock, groups: string[], index: number): MarkdownBlock {
  const raw = groups.join("\n");

  return {
    ...block,
    id: `${block.id}-li${index}`,
    raw,
    text: raw.replace(/\s+/g, " ").trim(),
    nodePath: `${block.nodePath}/fragment[${index}]`,
    unbreakable: false
  };
}
