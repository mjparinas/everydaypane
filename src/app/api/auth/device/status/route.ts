import { z } from "zod";

import { requestSession } from "@/server/auth";
import { deviceSignInStatus } from "@/server/deviceSignIn";
import { allowSessionMutation, json, readJson, unauthorized } from "@/server/http";

const body = z.object({ code: z.string().min(4).max(24) });

/** The approving phone asks whether the wall has claimed its unlock yet. Same checks as approve. */
export async function POST(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  if (!allowSessionMutation(req, session)) return json({ error: "Not allowed" }, 403);
  const parsed = body.safeParse(await readJson(req, 2_000).catch(() => null));
  if (!parsed.success) return json({ status: "expired" });
  return deviceSignInStatus(req, session, parsed.data.code);
}
