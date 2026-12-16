import "server-only";

import { z } from "zod";

import type { DashboardConfig } from "@/lib/config/schema";

import { choreBoard, choresTag, redeemChoreReward, setChoreDone } from "./chores";
import { json, readJson } from "./http";

// The chore chart's GET and POST, shared by the wall (`/api/display/chores/`) and phones (`/api/family/chores/`), so a
// tick from either is checked the same way. Callers check who is asking and pass that household's id and settings;
// `fromPhone` skips the wall's allowCheck gate.

export async function choresGet(req: Request, accountId: string, config: DashboardConfig): Promise<Response> {
  const body = await choreBoard(accountId, config);
  const tag = choresTag(body);
  if (req.headers.get("if-none-match") === tag)
    return new Response(null, { status: 304, headers: { etag: tag, "Cache-Control": "no-store" } });
  return json(body, 200, { etag: tag });
}

const pin = z
  .string()
  .regex(/^\d{4}$/)
  .optional();
const person = z.string().min(1).max(64);
const toggleBody = z.object({ chore: z.string().min(1).max(64), person, done: z.boolean(), pin });
const redeemBody = z.object({ redeem: z.string().min(1).max(64), person, pin });

/** Tick or untick a chore (PIN to untick when set), or redeem a reward. */
export async function choresPost(req: Request, accountId: string, config: DashboardConfig, fromPhone: boolean): Promise<Response> {
  const raw = await readJson(req, 1000).catch(() => null);
  const redeem = redeemBody.safeParse(raw);
  if (redeem.success) {
    const { redeem: reward, person, pin } = redeem.data;
    const result = await redeemChoreReward(accountId, config, { reward, person, pin, fromPhone });
    if (result === "stars") return json({ error: "Not enough stars." }, 409);
    return resultResponse(result);
  }
  const parsed = toggleBody.safeParse(raw);
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  return resultResponse(await setChoreDone(accountId, config, { ...parsed.data, fromPhone }));
}

function resultResponse(result: "ok" | "forbidden" | "pin"): Response {
  if (result === "ok") return json({ ok: true });
  if (result === "pin") return json({ error: "Wrong PIN." }, 403);
  return json({ error: "Not allowed" }, 403);
}
