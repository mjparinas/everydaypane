import { mcpUrl } from "@/lib/assistants";
import { SITE_URL } from "@/lib/site";
import { disconnect, listConnections } from "@/server/assistantAuth";
import { allowSessionMutation, json, unauthorized } from "@/server/http";
import { assistantsOn } from "@/server/oauthHttp";
import { planForAccount } from "@/server/planGates";
import { requestSession } from "@/server/viewer";

// The AI Assistants card in Settings and on the family page: the address to paste, and who has connected what.

export async function GET(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  return json({
    available: await assistantsOn(),
    included: (await planForAccount(session.accountId)) === "paid",
    url: mcpUrl(SITE_URL),
    admin: session.role === "admin",
    connections: await listConnections(session),
  });
}

/** Disconnects one (`?id=`): your own, or any in the household for an admin. */
export async function DELETE(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  if (!allowSessionMutation(req, session)) return json({ error: "Not allowed" }, 403);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!(await disconnect(session, id))) return json({ error: "That connection is already gone." }, 404);
  return json({ ok: true });
}
