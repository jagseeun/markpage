import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/api/session";

export async function POST(request: Request) {
  const userId = await requireUserId();
  if (userId instanceof Response) {
    return userId;
  }

  const body = await request.json().catch(() => null);
  const events = Array.isArray(body?.events) ? body.events : [];
  const applied: string[] = [];

  if (events.length === 0) {
    return Response.json({ applied });
  }

  await prisma.syncQueue.create({
    data: {
      userId,
      payload: events
    }
  });

  for (const event of events) {
    if (event?.type === "history:update") {
      const docId = String(event.payload?.docId ?? "");
      const lastPage = Number(event.payload?.lastPage ?? 1);
      const document = await prisma.document.findFirst({ where: { id: docId, userId } });

      if (document) {
        await prisma.readingHistory.upsert({
          where: { userId_docId: { userId, docId } },
          create: { userId, docId, lastPage },
          update: { lastPage, lastReadAt: new Date() }
        });
        applied.push(event.type);
      }
    }

    if (event?.type === "highlight:create") {
      const payload = event.payload;
      const docId = String(payload?.docId ?? "");
      const document = await prisma.document.findFirst({ where: { id: docId, userId } });

      if (document && payload?.range) {
        await prisma.highlight.create({
          data: {
            docId,
            page: Number(payload.page ?? 1),
            startNodePath: String(payload.range.startNodePath ?? ""),
            startOffset: Number(payload.range.startOffset ?? 0),
            endNodePath: String(payload.range.endNodePath ?? ""),
            endOffset: Number(payload.range.endOffset ?? 0),
            color: String(payload.color ?? "yellow")
          }
        });
        applied.push(event.type);
      }
    }

    if (event?.type === "highlight:delete") {
      const id = String(event.payload?.id ?? "");
      const result = await prisma.highlight.deleteMany({
        where: {
          id,
          document: {
            userId
          }
        }
      });

      if (result.count > 0) {
        applied.push(event.type);
      }
    }
  }

  return Response.json({ applied });
}
