import type { HighlightColor } from "@/lib/highlights/types";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/api/session";

const allowedColors = new Set<HighlightColor>(["yellow", "green", "blue", "red"]);

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const body = await request.json().catch(() => null);
  const docId = typeof body?.docId === "string" ? body.docId : "";
  const range = body?.range;

  if (!docId || !range || !Number.isInteger(body?.page)) {
    return Response.json({ error: "docId, page, and range are required" }, { status: 400 });
  }

  const document = await prisma.document.findFirst({
    where: {
      id: docId,
      userId
    }
  });

  if (!document) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  const color = allowedColors.has(body?.color) ? body.color : "yellow";
  const highlight = await prisma.highlight.create({
    data: {
      docId,
      page: body.page,
      startNodePath: String(range.startNodePath ?? ""),
      startOffset: Number(range.startOffset ?? 0),
      endNodePath: String(range.endNodePath ?? ""),
      endOffset: Number(range.endOffset ?? 0),
      color
    }
  });

  return Response.json({ highlight });
}
