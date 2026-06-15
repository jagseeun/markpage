import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/api/session";

export async function GET() {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const documents = await prisma.document.findMany({
    where: { userId },
    include: {
      readingHistory: {
        where: { userId },
        take: 1
      }
    },
    orderBy: { updatedAt: "desc" },
    take: 10
  });

  return Response.json({
    documents: documents.map((document) => ({
      id: document.id,
      hash: document.hash,
      title: document.title ?? "Untitled",
      totalPages: document.totalPages,
      viewMode: document.viewMode,
      lastPage: document.readingHistory[0]?.lastPage ?? 1,
      updatedAt: document.readingHistory[0]?.lastReadAt ?? document.updatedAt
    }))
  });
}

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const body = await request.json().catch(() => null);
  const hash = typeof body?.hash === "string" ? body.hash : "";

  if (!hash) {
    return Response.json({ error: "hash is required" }, { status: 400 });
  }

  const title = typeof body?.title === "string" && body.title.trim() ? body.title.trim() : "Untitled";
  const totalPages = Number.isInteger(body?.totalPages) ? body.totalPages : null;
  const viewMode = body?.viewMode === "scroll" ? "scroll" : "paged";

  const document = await prisma.document.upsert({
    where: {
      userId_hash: {
        userId,
        hash
      }
    },
    create: {
      userId,
      hash,
      title,
      totalPages,
      viewMode
    },
    update: {
      title,
      totalPages,
      viewMode
    }
  });

  await prisma.readingHistory.upsert({
    where: {
      userId_docId: {
        userId,
        docId: document.id
      }
    },
    create: {
      userId,
      docId: document.id,
      lastPage: 1
    },
    update: {}
  });

  return Response.json({ document });
}
