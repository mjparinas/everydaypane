import { z } from "zod";

import { requestSession } from "@/server/auth";
import { loadConfig } from "@/server/config";
import { allowSessionMutation, json, readJson, unauthorized } from "@/server/http";
import {
  clearPresence,
  deletePresencePlace,
  ensureHomePlace,
  listPresenceMembers,
  listPresencePlaces,
  reportPresence,
  upsertPresencePlace,
} from "@/server/mobilePresence";

// Phone GPS presence for the companion app (Melvin, 2026-11-29). Session only — not the kitchen edit token.

export async function GET(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  const accountId = session.accountId;
  const { config } = await loadConfig(accountId);
  await ensureHomePlace(accountId, config.location);
  const [places, members] = await Promise.all([listPresencePlaces(accountId), listPresenceMembers(accountId)]);
  return json({
    updatedAt: Date.now(),
    sharing: members.some((m) => m.memberKey === session.email),
    me: members.find((m) => m.memberKey === session.email) ?? null,
    places,
    members,
  });
}

const reportBody = z.object({
  op: z.literal("report"),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  accuracyM: z.number().min(0).max(50_000).nullable().optional(),
  displayName: z.string().trim().min(1).max(40).optional(),
});

const clearBody = z.object({ op: z.literal("clear") });

const placeBody = z.object({
  op: z.literal("place"),
  id: z.string().min(1).max(64).optional(),
  label: z.string().trim().min(1).max(40),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  radiusM: z.number().int().min(50).max(2000).default(150),
  kind: z.enum(["home", "school", "work", "custom"]).default("custom"),
});

const deletePlaceBody = z.object({
  op: z.literal("deletePlace"),
  id: z.string().min(1).max(64),
});

const body = z.discriminatedUnion("op", [reportBody, clearBody, placeBody, deletePlaceBody]);

export async function POST(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  if (!allowSessionMutation(req, session)) return json({ error: "Not allowed" }, 403);
  const accountId = session.accountId;
  const parsed = body.safeParse(await readJson(req, 4_000).catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);

  if (parsed.data.op === "clear") {
    await clearPresence(accountId, session.email);
    return json({ ok: true });
  }
  if (parsed.data.op === "deletePlace") {
    if (session.role !== "admin") return json({ error: "Not allowed" }, 403);
    return (await deletePresencePlace(accountId, parsed.data.id)) ? json({ ok: true }) : json({ error: "Not found" }, 404);
  }
  if (parsed.data.op === "place") {
    if (session.role !== "admin") return json({ error: "Not allowed" }, 403);
    const place = await upsertPresencePlace(accountId, parsed.data);
    return json({ place });
  }

  const name = parsed.data.displayName?.trim() || session.email.split("@")[0] || "Someone";
  const me = await reportPresence(accountId, {
    memberKey: session.email,
    displayName: name,
    lat: parsed.data.lat,
    lon: parsed.data.lon,
    accuracyM: parsed.data.accuracyM,
  });
  return json({ me });
}
