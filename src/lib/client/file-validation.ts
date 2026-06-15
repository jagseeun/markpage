export const MAX_MARKDOWN_FILE_SIZE = 50 * 1024 * 1024;

export type FileValidationResult =
  | { ok: true }
  | {
      ok: false;
      reason: "unsupportedFile" | "fileTooLarge";
      message: string;
    };

export function validateMarkdownFile(file: File): FileValidationResult {
  const lowerName = file.name.toLowerCase();

  if (!lowerName.endsWith(".md") && !lowerName.endsWith(".markdown")) {
    return { ok: false, reason: "unsupportedFile", message: "Only .md and .markdown files are supported." };
  }

  if (file.size > MAX_MARKDOWN_FILE_SIZE) {
    return { ok: false, reason: "fileTooLarge", message: "The file is larger than the 50MB limit." };
  }

  return { ok: true };
}

export async function readMarkdownFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  return decoder.decode(buffer);
}
