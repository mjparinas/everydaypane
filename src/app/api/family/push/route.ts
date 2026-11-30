import { z } from "zod";

import { requestSession } from "@/server/auth";
import { PUSH_CATEGORIES, registerPushToken, unregisterPushToken } from "@/server/familyPush";
import { allowSessionMutation, json, readJson, unauthorized } from "@/server/http";

const registerBody = z.object({
  op: z.literal("register"),
  token: z.string().trim().min(8).max(512),
  platform: z.enum(["ios", "android", "web"]),
  categories: z.array(z.enum(PUSH_CATEGORIES)).max(PUSH_CATEGORIES.length).optional(),
});

const unregisterBody = z.object({
  op: z.literal("unregister"),
  token: z.string().trim().min(8).max(512),
});

const body = z.discriminatedUnion("op", [registerBody, unregisterBody]);

export async function POST(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  if (!allowSessionMutation(req, session)) return json({ error: "Not allowed" }, 403);
  const parsed = body.safeParse(await readJson(req, 4_000).catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  if (parsed.data.op === "unregister") {
    await unregisterPushToken(session.accountId, parsed.data.token);
    return json({ ok: true });
  }
  await registerPushToken(session.accountId, {
    memberKey: session.email,
    token: parsed.data.token,
    platform: parsed.data.platform,
    categories: parsed.data.categories ?? [...PUSH_CATEGORIES],
  });
  return json({ ok: true });
}
