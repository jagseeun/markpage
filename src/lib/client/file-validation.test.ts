import { describe, expect, it } from "vitest";

import { MAX_MARKDOWN_FILE_SIZE, readMarkdownFile, validateMarkdownFile } from "./file-validation";

describe("validateMarkdownFile", () => {
  it("accepts markdown extensions", () => {
    expect(validateMarkdownFile(new File(["# ok"], "book.md")).ok).toBe(true);
    expect(validateMarkdownFile(new File(["# ok"], "book.markdown")).ok).toBe(true);
  });

  it("rejects unsupported extensions", () => {
    expect(validateMarkdownFile(new File(["hello"], "book.txt")).ok).toBe(false);
  });

  it("rejects files above 50MB", () => {
    const file = new File([new Uint8Array(MAX_MARKDOWN_FILE_SIZE + 1)], "big.md");
    expect(validateMarkdownFile(file).ok).toBe(false);
  });
});

describe("readMarkdownFile", () => {
  it("decodes UTF-8 markdown", async () => {
    await expect(readMarkdownFile(new File(["# Title"], "title.md"))).resolves.toBe("# Title");
  });
});
