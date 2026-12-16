import { z } from "zod";

import { touchConfig } from "@/server/config";
import { json, readJson, sameOrigin, unauthorized } from "@/server/http";
import { planForAccount } from "@/server/planGates";
import { adminFor } from "@/server/viewer";

const body = z.object({ baseVersion: z.number().int().nonnegative().optional() });

/** Bumps the settings version so watching displays reload at once (Household). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
  const session = await adminFor(req);
  if (!session) return unauthorized();
  if ((await planForAccount(session.accountId)) !== "paid") {
    return json({ error: "Instant refresh needs Household." }, 402);
  }
  const parsed = body.safeParse(await readJson(req, 200).catch(() => ({})));
  const expected = parsed.success ? parsed.data.baseVersion : undefined;
  const version = await touchConfig(session.accountId, Date.now(), expected);
  if (version === null) {
    return json({ error: "Someone else changed the dashboard. Reload before refreshing displays." }, 409);
  }
  return json({ ok: true, version });
}
