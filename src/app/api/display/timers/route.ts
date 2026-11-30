import { z } from "zod";

import { json, readJson, sameOrigin, unauthorized } from "@/server/http";
import { listSharedTimers, patchSharedTimer, startSharedTimer, sweepSharedTimers } from "@/server/sharedTimers";
import { accountIdOf, viewerFor } from "@/server/viewer";

// Shared kitchen timers on the wall (Melvin, 2026-11-29). Local widget storage remains a fallback when offline.

export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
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

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  const by = viewer.kind === "device" ? `display:${viewer.device.id}` : viewer.session.email; // person = admin preview
  const raw = await readJson(req, 2_000).catch(() => null);
  const start = startBody.safeParse(raw);
  if (start.success) {
    const result = await startSharedTimer(accountId, {
      label: start.data.label ?? "Timer",
      seconds: start.data.seconds,
      by,
    });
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
