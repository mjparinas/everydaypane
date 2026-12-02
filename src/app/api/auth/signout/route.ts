import { auth, clerkClient } from "@clerk/nextjs/server";

import { authTestMode, clearedTestSessionCookie, clerkConfigured } from "@/server/auth";
import { lockDisplayCookies } from "@/server/displayAuth";
import { json, sameOrigin } from "@/server/http";

function clerkClearCookies(req: Request): string[] {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  const names = new Set<string>(["__session", "__client_uat"]);
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const name = part.trim().split("=")[0]?.trim();
    if (name && (name.startsWith("__session") || name.startsWith("__client_uat"))) {
      names.add(name);
    }
  }
  return [...names].map((name) => `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`);
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);

  if (clerkConfigured()) {
    try {
      const { sessionId } = await auth();
      if (sessionId) {
        const client = await clerkClient();
        await client.sessions.revokeSession(sessionId);
      }
    } catch {
      // Client-side Clerk signOut is the primary path; this is best-effort.
    }
  }

  const res = json({ ok: true });
  if (authTestMode()) res.headers.append("Set-Cookie", clearedTestSessionCookie());
  if (clerkConfigured()) {
    for (const cookie of clerkClearCookies(req)) res.headers.append("Set-Cookie", cookie);
  }
  for (const cookie of lockDisplayCookies()) res.headers.append("Set-Cookie", cookie);
  return res;
}
