import { rateLimit } from "@/server/db";
import { allowFamilyMutation, familyEditorAccountId, familyEditorFor, familyEditorKey } from "@/server/familyAuth";
import { json, unauthorized } from "@/server/http";
import { timersGet, timersPost } from "@/server/timersApi";

// Shared kitchen timers for the Capacitor companion and signed-in family phones (Melvin, 2026-11-29).

export async function GET(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  return timersGet(familyEditorAccountId(editor));
}

export async function POST(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  const by = familyEditorKey(editor);
  if (!(await rateLimit(`timers:${by}`, 120, 60 * 60_000))) {
    return json({ error: "That's a lot of timers. Try again later." }, 429);
  }
  return timersPost(req, familyEditorAccountId(editor), by);
}
