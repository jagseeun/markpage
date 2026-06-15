import { describe, expect, it } from "vitest";

import { paginateBlocks } from "./paginate";
import type { MarkdownBlock } from "./types";

describe("paginateBlocks", () => {
  it("starts a new page for H2 even when the previous content is short", () => {
    const blocks = [
      block("h1", "heading", "# Intro", "Intro", 1),
      block("p1", "paragraph", "Short opening.", "Short opening."),
      block("h2", "heading", "## Next", "Next", 2),
      block("p2", "paragraph", "More content.", "More content.")
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 1000,
      blockHeights: {
        h1: 60,
        p1: 80,
        h2: 60,
        p2: 90
      }
    });

    expect(pages).toHaveLength(2);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(["h1", "p1"]);
    expect(pages[1].blocks.map((item) => item.id)).toEqual(["h2", "p2"]);
  });

  it("starts a new page for H2 when the previous page has enough content", () => {
    const blocks = [
      block("h1", "heading", "# Intro", "Intro", 1),
      block("p1", "paragraph", "Long opening.", "Long opening."),
      block("h2", "heading", "## Next", "Next", 2),
      block("p2", "paragraph", "More content.", "More content.")
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 1000,
      blockHeights: {
        h1: 70,
        p1: 280,
        h2: 60,
        p2: 90
      }
    });

    expect(pages).toHaveLength(2);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(["h1", "p1"]);
    expect(pages[1].blocks.map((item) => item.id)).toEqual(["h2", "p2"]);
  });

  it("keeps every block under an H2 on the same page until the next H1 or H2", () => {
    const blocks = [
      block("h1", "heading", "# Book", "Book", 1),
      block("h2a", "heading", "## Topic A", "Topic A", 2),
      block("p1", "paragraph", "Long topic content.", "Long topic content."),
      block("h3", "heading", "### Detail", "Detail", 3),
      block("p2", "paragraph", "More detail content.", "More detail content."),
      block("h2b", "heading", "## Topic B", "Topic B", 2),
      block("p3", "paragraph", "Next topic.", "Next topic.")
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 500,
      blockHeights: {
        h1: 60,
        h2a: 60,
        p1: 900,
        h3: 50,
        p2: 600,
        h2b: 60,
        p3: 100
      }
    });

    expect(pages).toHaveLength(2);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(["h1", "h2a", "p1", "h3", "p2"]);
    expect(pages[1].blocks.map((item) => item.id)).toEqual(["h2b", "p3"]);
  });

  it("attaches one or two H2 sections after a bare H1 page", () => {
    const blocks = [
      block("h1", "heading", "# Book", "Book", 1),
      block("h2a", "heading", "## Topic A", "Topic A", 2),
      block("p1", "paragraph", "Topic A content.", "Topic A content."),
      block("h2b", "heading", "## Topic B", "Topic B", 2),
      block("p2", "paragraph", "Topic B content.", "Topic B content."),
      block("h2c", "heading", "## Topic C", "Topic C", 2),
      block("p3", "paragraph", "Topic C content.", "Topic C content.")
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 1000,
      blockHeights: {
        h1: 60,
        h2a: 50,
        p1: 80,
        h2b: 50,
        p2: 80,
        h2c: 50,
        p3: 80
      }
    });

    expect(pages).toHaveLength(2);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(["h1", "h2a", "p1", "h2b", "p2"]);
    expect(pages[1].blocks.map((item) => item.id)).toEqual(["h2c", "p3"]);
  });

  it("moves unbreakable code blocks as a whole when they overflow", () => {
    const blocks = [
      block("h1", "heading", "# Intro", "Intro", 1),
      block("p1", "paragraph", "Content before code.", "Content before code."),
      block("code1", "code", "```ts\nconsole.log('hello')\n```", "console.log('hello')", undefined, true)
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 1000,
      blockHeights: {
        h1: 60,
        p1: 720,
        code1: 240
      }
    });

    expect(pages).toHaveLength(2);
    expect(pages[1].blocks).toHaveLength(1);
    expect(pages[1].blocks[0].id).toBe("code1");
  });

  it("keeps an H1 with a following code block instead of orphaning the title", () => {
    const blocks = [
      block("h1", "heading", "# Example", "Example", 1),
      block("code1", "code", "```ts\nconsole.log('hello')\n```", "console.log('hello')", undefined, true)
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 460,
      blockHeights: {
        h1: 70,
        code1: 420
      }
    });

    expect(pages).toHaveLength(1);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(["h1", "code1"]);
  });

  it("moves a heading to the next page when its following content would not fit", () => {
    const blocks = [
      block("h1", "heading", "# Intro", "Intro", 1),
      block("p1", "paragraph", "Opening content.", "Opening content."),
      block("h3", "heading", "### Detail", "Detail", 3),
      block("p2", "paragraph", "Detail content.", "Detail content.")
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 600,
      blockHeights: {
        h1: 60,
        p1: 280,
        h3: 50,
        p2: 130
      }
    });

    expect(pages).toHaveLength(2);
    expect(pages[0].blocks.map((item) => item.id)).toEqual(["h1", "p1"]);
    expect(pages[1].blocks.map((item) => item.id)).toEqual(["h3", "p2"]);
  });

  it("splits oversized paragraphs on readable sentence boundaries first", () => {
    const blocks = [
      block(
        "p1",
        "paragraph",
        "First sentence should stay together. Second sentence should stay together. Third sentence should stay together.",
        "First sentence should stay together. Second sentence should stay together. Third sentence should stay together."
      )
    ];

    const pages = paginateBlocks(blocks, {
      viewportHeight: 420,
      fontSize: 20,
      blockHeights: {
        p1: 900
      }
    });

    expect(pages.length).toBeGreaterThan(1);
    expect(pages.flatMap((page) => page.blocks).every((item) => item.raw.endsWith("."))).toBe(true);
  });
});

function block(
  id: string,
  type: MarkdownBlock["type"],
  raw: string,
  text: string,
  depth?: number,
  unbreakable = false
): MarkdownBlock {
  return {
    id,
    sourceIndex: 0,
    type,
    raw,
    text,
    depth,
    nodePath: id,
    unbreakable
  };
}
