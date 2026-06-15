import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/api/session";

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const body = await request.json().catch(() => null);
  const data: { totalPages?: number; viewMode?: string; title?: string } = {};

  if (Number.isInteger(body?.totalPages)) {
    data.totalPages = body.totalPages;
  }

  if (body?.viewMode === "paged" || body?.viewMode === "scroll") {
    data.viewMode = body.viewMode;
  }

  if (typeof body?.title === "string" && body.title.trim()) {
    data.title = body.title.trim();
  }

  const existing = await prisma.document.findFirst({
    where: {
      id: params.id,
      userId
    }
  });

  if (!existing) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  const document = await prisma.document.update({
    where: { id: params.id },
    data
  });

  return Response.json({ document });
}

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const result = await prisma.document.deleteMany({
    where: {
      id: params.id,
      userId
    }
  });

  if (result.count === 0) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
