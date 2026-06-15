import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";

export async function requireUserId(): Promise<string | Response> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;

  if (!userId) {
    return Response.json({ error: "Authentication required" }, { status: 401 });
  }

  return userId;
}
