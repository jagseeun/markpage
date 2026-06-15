import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/api/session";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const document = await prisma.document.findFirst({
    where: {
      id: params.id,
      userId
    }
  });

  if (!document) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  const highlights = await prisma.highlight.findMany({
    where: { docId: params.id },
    orderBy: { createdAt: "asc" }
  });

  return Response.json({
    highlights: highlights.map((highlight) => ({
      id: highlight.id,
      docId: highlight.docId,
      page: highlight.page,
      range: {
        startNodePath: highlight.startNodePath,
        startOffset: highlight.startOffset,
        endNodePath: highlight.endNodePath,
        endOffset: highlight.endOffset
      },
      color: highlight.color,
      createdAt: highlight.createdAt
    }))
  });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const result = await prisma.highlight.deleteMany({
    where: {
      id: params.id,
      document: {
        userId
      }
    }
  });

  if (result.count === 0) {
    return Response.json({ error: "Highlight not found" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
