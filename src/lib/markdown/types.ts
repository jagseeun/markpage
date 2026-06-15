export type MarkdownBlockType =
  | "heading"
  | "paragraph"
  | "list"
  | "code"
  | "table"
  | "blockquote"
  | "thematicBreak"
  | "html"
  | "other";

export type MarkdownBlock = {
  id: string;
  sourceIndex: number;
  type: MarkdownBlockType;
  depth?: number;
  raw: string;
  text: string;
  nodePath: string;
  unbreakable: boolean;
};

export type MarkdownPage = {
  index: number;
  title: string;
  blocks: MarkdownBlock[];
  markdown: string;
  estimatedHeight: number;
};

export type PaginationOptions = {
  viewportHeight: number;
  blockHeights?: Record<string, number>;
  fontSize?: number;
};
