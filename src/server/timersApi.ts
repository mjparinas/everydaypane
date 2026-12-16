import "server-only";

import { z } from "zod";

import { json, readJson } from "./http";
import { listSharedTimers, patchSharedTimer, startSharedTimer, sweepSharedTimers } from "./sharedTimers";

// Shared kitchen timers' GET and POST, used by the wall (`/api/display/timers/`) and phones (`/api/family/timers/`).
// Callers check who is asking and pass that household's id and who started or changed a timer (`by`).

export async function timersGet(accountId: string): Promise<Response> {
  const timers = await sweepSharedTimers(accountId);
  return json({ updatedAt: Date.now(), timers });
}

const startBody = z.object({
  label: z.string().trim().max(40).optional(),
  seconds: z
    .number()
    .int()
    .min(1)
    .max(24 * 3600),
});

const patchBody = z.object({
  id: z.string().min(1).max(64),
  op: z.enum(["pause", "resume", "add", "dismiss"]),
});

/** Start a timer, or pause, resume, add a minute to or dismiss one. */
export async function timersPost(req: Request, accountId: string, by: string): Promise<Response> {
  const raw = await readJson(req, 2_000).catch(() => null);
  const start = startBody.safeParse(raw);
  if (start.success) {
    const result = await startSharedTimer(accountId, { label: start.data.label ?? "Timer", seconds: start.data.seconds, by });
    if (result === "full") return json({ error: "Six timers are already running." }, 409);
    return json({ timer: result }, 201);
  }
  const patch = patchBody.safeParse(raw);
  if (!patch.success) return json({ error: "Bad request" }, 400);
  const result = await patchSharedTimer(accountId, patch.data.id, patch.data.op, by);
  if (result === "missing") return json({ error: "Not found" }, 404);
  if (result === "gone") return json({ ok: true, timers: await listSharedTimers(accountId) });
  return json({ timer: result, timers: await listSharedTimers(accountId) });
}
