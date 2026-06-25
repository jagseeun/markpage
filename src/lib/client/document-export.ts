import type { MarkdownBlock, MarkdownPage } from "@/lib/markdown/types";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const TEXT_MIME = "text/plain;charset=utf-8";
const encoder = new TextEncoder();

type ZipEntry = {
  name: string;
  data: Uint8Array;
};

type DocxNode = DocxParagraph | DocxTable;

type DocxParagraph = {
  type: "paragraph";
  text: string;
  style?: "Title" | "Heading1" | "Heading2" | "Heading3" | "Code" | "BlockQuote" | "ListParagraph" | "TableText";
};

type DocxTable = {
  type: "table";
  rows: string[][];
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
    lines.push(trimmedTitle, underline(trimmedTitle, "="), "");
  }

  flattenPageBlocks(pages).forEach((block) => {
    const blockLines = blockToPlainTextLines(block);
    if (blockLines.length === 0) {
      return;
    }

    lines.push(...blockLines, "");
  });

  return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

export function createDocxDocumentBlob(title: string, pages: MarkdownPage[]) {
  const documentXml = buildDocumentXml(buildDocxNodes(title, pages));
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

function buildDocxNodes(title: string, pages: MarkdownPage[]): DocxNode[] {
  const nodes: DocxNode[] = [];
  const trimmedTitle = title.trim();

  if (trimmedTitle) {
    nodes.push(paragraph(trimmedTitle, "Title"));
  }

  flattenPageBlocks(pages).forEach((block) => {
    nodes.push(...blockToDocxNodes(block));
  });

  return nodes.length > 0 ? nodes : [paragraph(title || "Untitled", "Title")];
}

function flattenPageBlocks(pages: MarkdownPage[]) {
  return pages.flatMap((page) => page.blocks);
}

function blockToPlainTextLines(block: MarkdownBlock): string[] {
  if (block.type === "heading") {
    const text = block.text || stripMarkdownSyntax(block.raw);

    if (!text) {
      return [];
    }

    if (block.depth === 1) {
      return [text, underline(text, "=")];
    }

    if (block.depth === 2) {
      return [text, underline(text, "-")];
    }

    return [`### ${text}`];
  }

  if (block.type === "code") {
    const language = block.raw.match(/^```([^\n`]*)/)?.[1]?.trim() ?? "";
    return [`\`\`\`${language}`, ...(stripCodeFence(block.raw) || block.text).split(/\r?\n/), "```"];
  }

  if (block.type === "list") {
    return block.raw
      .split(/\r?\n/)
      .map((line) =>
        line
          .replace(/^(\s*)[-*+]\s+/, "$1- ")
          .replace(/^(\s*)(\d+)[.)]\s+/, "$1$2. ")
          .trimEnd()
      );
  }

  if (block.type === "blockquote") {
    return block.raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*>\s?/, "").trimEnd())
      .filter((line) => line.trim())
      .map((line) => `> ${line}`);
  }

  if (block.type === "table") {
    return formatPlainTextTable(markdownTableData(block.raw));
  }

  if (block.type === "thematicBreak") {
    return ["-----"];
  }

  const text = block.text || stripMarkdownSyntax(block.raw);
  return text ? splitParagraphText(text) : [];
}

function blockToDocxNodes(block: MarkdownBlock): DocxNode[] {
  if (block.type === "heading") {
    const depth = Math.min(Math.max(block.depth ?? 3, 1), 3) as 1 | 2 | 3;
    return [paragraph(block.text || stripMarkdownSyntax(block.raw), `Heading${depth}`)];
  }

  if (block.type === "code") {
    return splitLines(stripCodeFence(block.raw) || block.text).map((text) => paragraph(text, "Code"));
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
      .map((text) => paragraph(text, "ListParagraph"));
  }

  if (block.type === "blockquote") {
    return block.raw
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*>\s?/, "").trimEnd())
      .filter((line) => line.trim())
      .map((text) => paragraph(text, "BlockQuote"));
  }

  if (block.type === "table") {
    const rows = markdownTableData(block.raw);
    return rows.length > 0 ? [{ type: "table", rows }] : [];
  }

  if (block.type === "thematicBreak") {
    return [paragraph("-----")];
  }

  return splitParagraphText(block.text || stripMarkdownSyntax(block.raw)).map((text) => paragraph(text));
}

function paragraph(text: string, style?: DocxParagraph["style"]): DocxParagraph {
  return {
    type: "paragraph",
    text,
    style
  };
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

function markdownTableData(raw: string) {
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
    );
}

function formatPlainTextTable(rows: string[][]) {
  if (rows.length === 0) {
    return [];
  }

  const columnCount = Math.max(...rows.map((row) => row.length));
  const widths = Array.from({ length: columnCount }, (_, column) =>
    Math.min(32, Math.max(...rows.map((row) => displayWidth(row[column] ?? ""))))
  );
  const divider = widths.map((width) => "-".repeat(Math.max(width, 3))).join("-+-");

  return rows.flatMap((row, index) => {
    const line = widths.map((width, column) => padCell(row[column] ?? "", width)).join(" | ");
    return index === 0 && rows.length > 1 ? [line, divider] : [line];
  });
}

function padCell(value: string, width: number) {
  const overflowSafeValue = value.length > 32 ? `${value.slice(0, 29)}...` : value;
  return `${overflowSafeValue}${" ".repeat(Math.max(0, width - displayWidth(overflowSafeValue)))}`;
}

function displayWidth(value: string) {
  return Array.from(value).reduce((width, character) => width + (character.charCodeAt(0) > 0xff ? 2 : 1), 0);
}

function underline(text: string, character: "=" | "-") {
  return character.repeat(Math.min(Math.max(displayWidth(text), 6), 80));
}

function stripMarkdownSyntax(raw: string) {
  return raw
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~`]+/g, "")
    .trim();
}

function buildDocumentXml(nodes: DocxNode[]) {
  return xmlDeclaration(
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:body>${nodes.map(docxNodeXml).join("")}${sectionPropertiesXml()}</w:body>` +
      `</w:document>`
  );
}

function docxNodeXml(node: DocxNode) {
  return node.type === "table" ? docxTableXml(node) : docxParagraphXml(node);
}

function docxParagraphXml(paragraph: DocxParagraph) {
  const style = paragraph.style ? `<w:pPr><w:pStyle w:val="${paragraph.style}"/></w:pPr>` : "";
  return `<w:p>${style}<w:r>${docxTextXml(paragraph.text)}</w:r></w:p>`;
}

function docxTableXml(table: DocxTable) {
  const columnCount = Math.max(...table.rows.map((row) => row.length), 1);
  const cellWidth = Math.floor(9360 / columnCount);

  return (
    "<w:tbl>" +
    "<w:tblPr>" +
    '<w:tblW w:w="0" w:type="auto"/>' +
    '<w:tblLook w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>' +
    "<w:tblBorders>" +
    '<w:top w:val="single" w:sz="6" w:color="D5DAE2"/>' +
    '<w:left w:val="single" w:sz="6" w:color="D5DAE2"/>' +
    '<w:bottom w:val="single" w:sz="6" w:color="D5DAE2"/>' +
    '<w:right w:val="single" w:sz="6" w:color="D5DAE2"/>' +
    '<w:insideH w:val="single" w:sz="4" w:color="E5E7EB"/>' +
    '<w:insideV w:val="single" w:sz="4" w:color="E5E7EB"/>' +
    "</w:tblBorders>" +
    "</w:tblPr>" +
    table.rows.map((row, rowIndex) => docxTableRowXml(row, columnCount, cellWidth, rowIndex === 0)).join("") +
    "</w:tbl>"
  );
}

function docxTableRowXml(row: string[], columnCount: number, cellWidth: number, isHeader: boolean) {
  const cells = Array.from({ length: columnCount }, (_, index) => row[index] ?? "");

  return `<w:tr>${cells.map((cell) => docxTableCellXml(cell, cellWidth, isHeader)).join("")}</w:tr>`;
}

function docxTableCellXml(text: string, cellWidth: number, isHeader: boolean) {
  return (
    "<w:tc>" +
    `<w:tcPr><w:tcW w:w="${cellWidth}" w:type="dxa"/>${
      isHeader ? '<w:shd w:val="clear" w:color="auto" w:fill="F3F4F6"/>' : ""
    }</w:tcPr>` +
    `<w:p><w:pPr><w:pStyle w:val="TableText"/></w:pPr><w:r>${isHeader ? "<w:rPr><w:b/></w:rPr>" : ""}${docxTextXml(
      text
    )}</w:r></w:p>` +
    "</w:tc>"
  );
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
    '<w:pgMar w:top="1280" w:right="1320" w:bottom="1280" w:left="1320" w:header="720" w:footer="720" w:gutter="0"/>' +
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
      docDefaultsXml() +
      styleXml("Normal", "Normal", { fontSize: 22, line: 360, spaceAfter: 160 }) +
      styleXml("Title", "Title", { basedOn: "Normal", fontSize: 40, bold: true, color: "111827", spaceAfter: 360 }) +
      styleXml("Heading1", "heading 1", {
        basedOn: "Normal",
        fontSize: 32,
        bold: true,
        color: "111827",
        keepNext: true,
        spaceBefore: 360,
        spaceAfter: 160,
        borderBottom: "D1D5DB"
      }) +
      styleXml("Heading2", "heading 2", {
        basedOn: "Normal",
        fontSize: 27,
        bold: true,
        color: "1F2937",
        keepNext: true,
        spaceBefore: 280,
        spaceAfter: 120
      }) +
      styleXml("Heading3", "heading 3", {
        basedOn: "Normal",
        fontSize: 23,
        bold: true,
        color: "374151",
        keepNext: true,
        spaceBefore: 220,
        spaceAfter: 100
      }) +
      styleXml("Code", "Code", {
        basedOn: "Normal",
        fontSize: 19,
        font: "Consolas",
        shading: "F3F4F6",
        color: "111827",
        indentLeft: 220,
        spaceAfter: 0
      }) +
      styleXml("BlockQuote", "Block Quote", {
        basedOn: "Normal",
        italic: true,
        color: "4B5563",
        borderLeft: "9CA3AF",
        indentLeft: 340,
        spaceAfter: 120
      }) +
      styleXml("ListParagraph", "List Paragraph", { basedOn: "Normal", indentLeft: 360, spaceAfter: 80 }) +
      styleXml("TableText", "Table Text", { basedOn: "Normal", fontSize: 20, line: 300, spaceAfter: 60 }) +
      "</w:styles>"
  );
}

function docDefaultsXml() {
  return (
    "<w:docDefaults><w:rPrDefault><w:rPr>" +
    '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Malgun Gothic"/>' +
    '<w:color w:val="111827"/>' +
    "</w:rPr></w:rPrDefault></w:docDefaults>"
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
    color?: string;
    shading?: string;
    borderLeft?: string;
    borderBottom?: string;
    keepNext?: boolean;
    indentLeft?: number;
    line?: number;
    spaceBefore?: number;
    spaceAfter?: number;
  }
) {
  const basedOn = options.basedOn ? `<w:basedOn w:val="${options.basedOn}"/>` : "";
  const paragraphProperties =
    options.indentLeft ||
    options.spaceBefore ||
    options.spaceAfter ||
    options.line ||
    options.shading ||
    options.borderLeft ||
    options.borderBottom ||
    options.keepNext
      ? `<w:pPr>${options.keepNext ? "<w:keepNext/>" : ""}${options.indentLeft ? `<w:ind w:left="${options.indentLeft}"/>` : ""}${
          options.spaceBefore || options.spaceAfter || options.line
            ? `<w:spacing w:before="${options.spaceBefore ?? 0}" w:after="${options.spaceAfter ?? 0}"${
                options.line ? ` w:line="${options.line}" w:lineRule="auto"` : ""
              }/>`
            : ""
        }${options.shading ? `<w:shd w:val="clear" w:color="auto" w:fill="${options.shading}"/>` : ""}${
          options.borderLeft || options.borderBottom
            ? `<w:pBdr>${
                options.borderLeft ? `<w:left w:val="single" w:sz="12" w:space="6" w:color="${options.borderLeft}"/>` : ""
              }${options.borderBottom ? `<w:bottom w:val="single" w:sz="6" w:space="4" w:color="${options.borderBottom}"/>` : ""}</w:pBdr>`
            : ""
        }</w:pPr>`
      : "";
  const runProperties =
    options.font || options.fontSize || options.bold || options.italic || options.color
      ? `<w:rPr>${
          options.font ? `<w:rFonts w:ascii="${options.font}" w:hAnsi="${options.font}" w:eastAsia="${options.font}"/>` : ""
        }${options.bold ? "<w:b/>" : ""}${options.italic ? "<w:i/>" : ""}${
          options.color ? `<w:color w:val="${options.color}"/>` : ""
        }${options.fontSize ? `<w:sz w:val="${options.fontSize}"/>` : ""}</w:rPr>`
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
