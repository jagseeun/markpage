import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/api/session";

export async function GET(_request: Request, { params }: { params: { docId: string } }) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const history = await prisma.readingHistory.findFirst({
    where: {
      userId,
      docId: params.docId,
      document: {
        userId
      }
    }
  });

  return Response.json({
    history: history
      ? {
          docId: history.docId,
          lastPage: history.lastPage,
          lastReadAt: history.lastReadAt
        }
      : null
  });
}

export async function PATCH(request: Request, { params }: { params: { docId: string } }) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const body = await request.json().catch(() => null);
  const lastPage = Number.isInteger(body?.lastPage) ? Math.max(1, body.lastPage) : 1;
  const document = await prisma.document.findFirst({
    where: {
      id: params.docId,
      userId
    }
  });

  if (!document) {
    return Response.json({ error: "Document not found" }, { status: 404 });
  }

  const history = await prisma.readingHistory.upsert({
    where: {
      userId_docId: {
        userId,
        docId: params.docId
      }
    },
    create: {
      userId,
      docId: params.docId,
      lastPage,
      lastReadAt: new Date()
    },
    update: {
      lastPage,
      lastReadAt: new Date()
    }
  });

  return Response.json({ history });
}
