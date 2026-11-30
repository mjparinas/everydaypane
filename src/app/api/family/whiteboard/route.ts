import { z } from "zod";

import { allowFamilyMutation, familyEditorFor } from "@/server/familyAuth";
import { json, readJson, unauthorized } from "@/server/http";
import { appendStroke, clearWhiteboard, getWhiteboard, sanitizeStroke, whiteboardTag } from "@/server/whiteboard";

// Shared kitchen whiteboard for the companion / family phones (Melvin, 2026-11-29). Same board as the wall.

export async function GET(req: Request) {
  if (!(await familyEditorFor(req))) return unauthorized();
  const body = await getWhiteboard();
  const tag = whiteboardTag(body);
  if (req.headers.get("if-none-match") === tag)
    return new Response(null, { status: 304, headers: { etag: tag, "Cache-Control": "no-store" } });
  return json(body, 200, { etag: tag });
}

const strokeBody = z.object({
  op: z.literal("stroke"),
  revision: z.number().int().min(0).max(1_000_000_000),
  stroke: z.unknown(),
});

const clearBody = z.object({
  op: z.literal("clear"),
  revision: z.number().int().min(0).max(1_000_000_000),
});

const body = z.discriminatedUnion("op", [strokeBody, clearBody]);

export async function POST(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  const parsed = body.safeParse(await readJson(req, 40_000).catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);

  if (parsed.data.op === "clear") {
    const result = await clearWhiteboard(parsed.data.revision);
    if (!result.ok) return json({ error: "stale", board: result.data }, 409);
    return json({ ok: true, board: result.data });
  }

  const stroke = sanitizeStroke(parsed.data.stroke);
  if (!stroke) return json({ error: "Bad stroke" }, 400);
  const result = await appendStroke(parsed.data.revision, stroke);
  if (!result.ok && result.reason === "stale") return json({ error: "stale", board: result.data }, 409);
  return json({ ok: true, board: result.data });
}
