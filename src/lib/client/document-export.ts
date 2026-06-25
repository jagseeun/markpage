import type { MarkdownBlock, MarkdownPage } from "@/lib/markdown/types";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TEXT_MIME = "text/plain;charset=utf-8";
const encoder = new TextEncoder();

type ZipEntry = {
  name: string;
  data: Uint8Array;
};

type DocxParagraph = {
  text: string;
  style?: "Title" | "Heading1" | "Heading2" | "Heading3" | "Code" | "BlockQuote" | "ListParagraph" | "TableText";
};

export function downloadTextDocument(title: string, pages: MarkdownPage[]) {
  downloadBlob(new Blob([buildPlainTextDocument(title, pages)], { type: TEXT_MIME }), createSafeExportFilename(title, "txt"));
}

export function downloadDocxDocument(title: string, pages: MarkdownPage[]) {
  downloadBlob(createDocxDocumentBlob(title, pages), createSafeExportFilename(title, "docx"));
}

export function buildPlainTextDocument(title: string, pages: MarkdownPage[]) {
  const lines: string[] = [];
  const trimmedTitle = title.trim();

  if (trimmedTitle) {
    lines.push(trimmedTitle, "");
  }

  flattenPageBlocks(pages).forEach((block) => {
    const text = blockToPlainText(block);
    if (!text.trim()) {
      return;
    }

    lines.push(text, "");
  });

  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

export function createDocxDocumentBlob(title: string, pages: MarkdownPage[]) {
  const documentXml = buildDocumentXml(buildDocxParagraphs(title, pages));
  const now = new Date().toISOString();

  return createZipBlob(
    [
      textEntry("[Content_Types].xml", contentTypesXml()),
      textEntry("_rels/.rels", rootRelsXml()),
      textEntry("docProps/core.xml", corePropertiesXml(title, now)),
      textEntry("docProps/app.xml", appPropertiesXml()),
      textEntry("word/document.xml", documentXml),
      textEntry("word/styles.xml", stylesXml()),
      textEntry("word/_rels/document.xml.rels", documentRelsXml())
    ],
    DOCX_MIME
  );
}

export function createSafeExportFilename(title: string, extension: "txt" | "docx") {
  const safeBase =
    title
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ")
      .replace(/\s+/g, " ")
      .slice(0, 80)
      .trim() || "document";

  return `${safeBase}.${extension}`;
}

function buildDocxParagraphs(title: string, pages: MarkdownPage[]): DocxParagraph[] {
  const paragraphs: DocxParagraph[] = [];
  const trimmedTitle = title.trim();

  if (trimmedTitle) {
    paragraphs.push({ text: trimmedTitle, style: "Title" });
  }

  flattenPageBlocks(pages).forEach((block) => {
    paragraphs.push(...blockToDocxParagraphs(block));
  });

  return paragraphs.length > 0 ? paragraphs : [{ text: title || "Untitled", style: "Title" as const }];
}

function flattenPageBlocks(pages: MarkdownPage[]) {
  return pages.flatMap((page) => page.blocks);
}

function blockToPlainText(block: MarkdownBlock) {
  if (block.type === "code") {
    return stripCodeFence(block.raw) || block.text;
  }

  if (block.type === "list") {
    return block.raw
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^(\s*)[-*+]\s+/, "$1- ")
          .replace(/^(\s*)(\d+)[.)]\s+/, "$1$2. ")
          .trimEnd()
      )
      .join("\n");
  }

  if (block.type === "blockquote") {
    return block.raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*>\s?/, "").trimEnd())
      .join("\n");
  }

  if (block.type === "table") {
    return markdownTableRows(block.raw).join("\n");
  }

  if (block.type === "thematicBreak") {
    return "-----";
  }

  return block.text || stripMarkdownSyntax(block.raw);
}

function blockToDocxParagraphs(block: MarkdownBlock): DocxParagraph[] {
  if (block.type === "heading") {
    const depth = Math.min(Math.max(block.depth ?? 3, 1), 3) as 1 | 2 | 3;
    return [{ text: block.text || stripMarkdownSyntax(block.raw), style: `Heading${depth}` }];
  }

  if (block.type === "code") {
    return splitLines(stripCodeFence(block.raw) || block.text).map((text) => ({ text, style: "Code" }));
  }

  if (block.type === "list") {
    return block.raw
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^\s*[-*+]\s+/, "- ")
          .replace(/^\s*(\d+)[.)]\s+/, "$1. ")
          .trimEnd()
      )
      .filter((line) => line.trim())
      .map((text) => ({ text, style: "ListParagraph" }));
  }

  if (block.type === "blockquote") {
    return block.raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*>\s?/, "").trimEnd())
      .filter((line) => line.trim())
      .map((text) => ({ text, style: "BlockQuote" }));
  }

  if (block.type === "table") {
    return markdownTableRows(block.raw).map((text) => ({ text, style: "TableText" }));
  }

  if (block.type === "thematicBreak") {
    return [{ text: "-----" }];
  }

  return splitParagraphText(block.text || stripMarkdownSyntax(block.raw)).map((text) => ({ text }));
}

function splitParagraphText(text: string) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  return paragraphs.length > 0 ? paragraphs : [text.trim()];
}

function splitLines(text: string) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  return lines.length > 0 ? lines : [""];
}

function stripCodeFence(raw: string) {
  return raw
    .replace(/^```[^\n]*\n?/, "")
    .replace(/\n?```$/, "")
    .replace(/^~~~[^\n]*\n?/, "")
    .replace(/\n?~~~$/, "");
}

function markdownTableRows(raw: string) {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line))
    .map((line) =>
      line
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map((cell) => cell.trim())
        .join("\t")
    );
}

function stripMarkdownSyntax(raw: string) {
  return raw
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~`]+/g, "")
    .trim();
}

function buildDocumentXml(paragraphs: DocxParagraph[]) {
  return xmlDeclaration(
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:body>${paragraphs.map(docxParagraphXml).join("")}${sectionPropertiesXml()}</w:body>` +
      `</w:document>`
  );
}

function docxParagraphXml(paragraph: DocxParagraph) {
  const style = paragraph.style ? `<w:pPr><w:pStyle w:val="${paragraph.style}"/></w:pPr>` : "";
  return `<w:p>${style}<w:r>${docxTextXml(paragraph.text)}</w:r></w:p>`;
}

function docxTextXml(text: string) {
  const parts = text.split(/(\t|\n)/);

  if (parts.length === 0 || (parts.length === 1 && parts[0] === "")) {
    return "<w:t></w:t>";
  }

  return parts
    .map((part) => {
      if (part === "\t") {
        return "<w:tab/>";
      }
      if (part === "\n") {
        return "<w:br/>";
      }
      return `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`;
    })
    .join("");
}

function sectionPropertiesXml() {
  return (
    "<w:sectPr>" +
    '<w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>' +
    "</w:sectPr>"
  );
}

function contentTypesXml() {
  return xmlDeclaration(
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      "</Types>"
  );
}

function rootRelsXml() {
  return xmlDeclaration(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      "</Relationships>"
  );
}

function documentRelsXml() {
  return xmlDeclaration(
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      "</Relationships>"
  );
}

function corePropertiesXml(title: string, timestamp: string) {
  return xmlDeclaration(
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
      'xmlns:dc="http://purl.org/dc/elements/1.1/" ' +
      'xmlns:dcterms="http://purl.org/dc/terms/" ' +
      'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      `<dc:title>${escapeXml(title)}</dc:title>` +
      "<dc:creator>MarkPage</dc:creator>" +
      "<cp:lastModifiedBy>MarkPage</cp:lastModifiedBy>" +
      `<dcterms:created xsi:type="dcterms:W3CDTF">${timestamp}</dcterms:created>` +
      `<dcterms:modified xsi:type="dcterms:W3CDTF">${timestamp}</dcterms:modified>` +
      "</cp:coreProperties>"
  );
}

function appPropertiesXml() {
  return xmlDeclaration(
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" ' +
      'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      "<Application>MarkPage</Application>" +
      "</Properties>"
  );
}

function stylesXml() {
  return xmlDeclaration(
    '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      styleXml("Normal", "Normal", { fontSize: 22 }) +
      styleXml("Title", "Title", { basedOn: "Normal", fontSize: 36, bold: true, spaceAfter: 320 }) +
      styleXml("Heading1", "heading 1", { basedOn: "Normal", fontSize: 32, bold: true, spaceBefore: 360, spaceAfter: 160 }) +
      styleXml("Heading2", "heading 2", { basedOn: "Normal", fontSize: 28, bold: true, spaceBefore: 280, spaceAfter: 140 }) +
      styleXml("Heading3", "heading 3", { basedOn: "Normal", fontSize: 24, bold: true, spaceBefore: 220, spaceAfter: 120 }) +
      styleXml("Code", "Code", { basedOn: "Normal", fontSize: 19, font: "Consolas", spaceAfter: 80 }) +
      styleXml("BlockQuote", "Block Quote", { basedOn: "Normal", italic: true, indentLeft: 360, spaceAfter: 120 }) +
      styleXml("ListParagraph", "List Paragraph", { basedOn: "Normal", indentLeft: 360, spaceAfter: 80 }) +
      styleXml("TableText", "Table Text", { basedOn: "Normal", fontSize: 20, spaceAfter: 80 }) +
      "</w:styles>"
  );
}

function styleXml(
  id: string,
  name: string,
  options: {
    basedOn?: string;
    font?: string;
    fontSize?: number;
    bold?: boolean;
    italic?: boolean;
    indentLeft?: number;
    spaceBefore?: number;
    spaceAfter?: number;
  }
) {
  const basedOn = options.basedOn ? `<w:basedOn w:val="${options.basedOn}"/>` : "";
  const paragraphProperties =
    options.indentLeft || options.spaceBefore || options.spaceAfter
      ? `<w:pPr>${options.indentLeft ? `<w:ind w:left="${options.indentLeft}"/>` : ""}${
          options.spaceBefore || options.spaceAfter
            ? `<w:spacing w:before="${options.spaceBefore ?? 0}" w:after="${options.spaceAfter ?? 0}"/>`
            : ""
        }</w:pPr>`
      : "";
  const runProperties =
    options.font || options.fontSize || options.bold || options.italic
      ? `<w:rPr>${options.font ? `<w:rFonts w:ascii="${options.font}" w:hAnsi="${options.font}" w:eastAsia="${options.font}"/>` : ""}${
          options.bold ? "<w:b/>" : ""
        }${options.italic ? "<w:i/>" : ""}${options.fontSize ? `<w:sz w:val="${options.fontSize}"/>` : ""}</w:rPr>`
      : "";

  return (
    `<w:style w:type="paragraph" w:styleId="${id}">` +
    `<w:name w:val="${escapeXml(name)}"/>` +
    basedOn +
    paragraphProperties +
    runProperties +
    "</w:style>"
  );
}

function xmlDeclaration(xml: string) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`;
}

function textEntry(name: string, text: string): ZipEntry {
  return {
    name,
    data: encoder.encode(text)
  };
}

function createZipBlob(entries: ZipEntry[], type: string) {
  const localParts: ArrayBuffer[] = [];
  const centralParts: ArrayBuffer[] = [];
  let offset = 0;

  entries.forEach((entry) => {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);

    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, 0, true);
    localView.setUint16(10, 0, true);
    localView.setUint16(12, 33, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, entry.data.length, true);
    localView.setUint32(22, entry.data.length, true);
    localView.setUint16(26, nameBytes.length, true);
    localView.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(toArrayBuffer(localHeader), toArrayBuffer(entry.data));

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(centralHeader.buffer);

    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, 0, true);
    centralView.setUint16(12, 0, true);
    centralView.setUint16(14, 33, true);
    centralView.setUint32(16, crc, true);
    centralView.setUint32(20, entry.data.length, true);
    centralView.setUint32(24, entry.data.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint16(30, 0, true);
    centralView.setUint16(32, 0, true);
    centralView.setUint16(34, 0, true);
    centralView.setUint16(36, 0, true);
    centralView.setUint32(38, 0, true);
    centralView.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(toArrayBuffer(centralHeader));
    offset += localHeader.length + entry.data.length;
  });

  const centralSize = centralParts.reduce((total, part) => total + part.byteLength, 0);
  const endRecord = new Uint8Array(22);
  const endView = new DataView(endRecord.buffer);

  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  endView.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, toArrayBuffer(endRecord)], { type });
}

function toArrayBuffer(data: Uint8Array) {
  const buffer = new ArrayBuffer(data.byteLength);
  new Uint8Array(buffer).set(data);
  return buffer;
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;

  for (let index = 0; index < data.length; index += 1) {
    crc = crc32Table[(crc ^ data[index]) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

const crc32Table = Array.from({ length: 256 }, (_, index) => {
  let value = index;

  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }

  return value >>> 0;
});

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
