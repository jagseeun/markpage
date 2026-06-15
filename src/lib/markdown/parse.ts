import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

import type { MarkdownBlock, MarkdownBlockType } from "./types";

type MdastPoint = {
  offset?: number;
};

type MdastNode = {
  type: string;
  depth?: number;
  value?: string;
  children?: MdastNode[];
  position?: {
    start?: MdastPoint;
    end?: MdastPoint;
  };
};

const typeMap: Record<string, MarkdownBlockType> = {
  heading: "heading",
  paragraph: "paragraph",
  list: "list",
  code: "code",
  table: "table",
  blockquote: "blockquote",
  thematicBreak: "thematicBreak",
  html: "html"
};

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(markdown) as MdastNode;
  const children = tree.children ?? [];
  const counts = new Map<string, number>();

  return children
    .map((node, index) => {
      const typeCount = counts.get(node.type) ?? 0;
      counts.set(node.type, typeCount + 1);

      const start = node.position?.start?.offset ?? 0;
      const end = node.position?.end?.offset ?? start;
      const raw = markdown.slice(start, end).trimEnd();
      const blockType = typeMap[node.type] ?? "other";

      return {
        id: `b-${index}`,
        sourceIndex: index,
        type: blockType,
        depth: node.depth,
        raw,
        text: extractText(node),
        nodePath: `${node.type}[${typeCount}]`,
        unbreakable: blockType === "code" || blockType === "table" || blockType === "html"
      } satisfies MarkdownBlock;
    })
    .filter((block) => block.raw.length > 0);
}

function extractText(node: MdastNode): string {
  if (typeof node.value === "string") {
    return node.value;
  }

  return (node.children ?? []).map(extractText).join(" ").replace(/\s+/g, " ").trim();
}
