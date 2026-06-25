import { describe, expect, it } from "vitest";

import { buildPlainTextDocument, createDocxDocumentBlob, createSafeExportFilename } from "./document-export";
import type { MarkdownBlock, MarkdownPage } from "@/lib/markdown/types";

describe("document export", () => {
  it("builds a readable plain text document", () => {
    const text = buildPlainTextDocument("Guide", [
      page([
        block("h1", "heading", "# 시작", "시작", 1),
        block("p1", "paragraph", "Hello **world**", "Hello world"),
        block("table", "table", "| A | B |\n| --- | --- |\n| left | right |", "A B left right"),
        block("code", "code", "```ts\nconsole.log('ok')\n```", "console.log('ok')")
      ])
    ]);

    expect(text).toContain("Guide");
    expect(text).toContain("=====");
    expect(text).toContain("시작");
    expect(text).toContain("A    | B");
    expect(text).toContain("-----+------");
    expect(text).toContain("Hello world");
    expect(text).toContain("```ts");
    expect(text).toContain("console.log('ok')");
  });

  it("creates a docx zip with document parts", async () => {
    const blob = createDocxDocumentBlob("Guide", [
      page([
        block("p1", "paragraph", "Hello", "Hello"),
        block("table", "table", "| A | B |\n| --- | --- |\n| left | right |", "A B left right")
      ])
    ]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const decoded = new TextDecoder().decode(bytes);

    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(decoded).toContain("[Content_Types].xml");
    expect(decoded).toContain("word/document.xml");
    expect(decoded).toContain("<w:t xml:space=\"preserve\">Hello</w:t>");
    expect(decoded).toContain("<w:tbl>");
    expect(decoded).toContain("w:styleId=\"Title\"");
    expect(decoded).toContain("w:styleId=\"Code\"");
  });

  it("sanitizes export filenames", () => {
    expect(createSafeExportFilename('a/b:c*"d', "docx")).toBe("a b c d.docx");
    expect(createSafeExportFilename("   ", "txt")).toBe("document.txt");
  });
});

function page(blocks: MarkdownBlock[]): MarkdownPage {
  return {
    index: 1,
    title: "Guide",
    blocks,
    markdown: blocks.map((item) => item.raw).join("\n\n"),
    estimatedHeight: 100
  };
}

function block(
  id: string,
  type: MarkdownBlock["type"],
  raw: string,
  text: string,
  depth?: number
): MarkdownBlock {
  return {
    id,
    sourceIndex: 0,
    type,
    raw,
    text,
    depth,
    nodePath: id,
    unbreakable: type === "code" || type === "table" || type === "html"
  };
}
