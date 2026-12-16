import { choresGet, choresPost } from "@/server/choresApi";
import { loadConfig } from "@/server/config";
import { rateLimit } from "@/server/db";
import { allowFamilyMutation, familyEditorAccountId, familyEditorFor, familyEditorKey } from "@/server/familyAuth";
import { json, unauthorized } from "@/server/http";

// Kids chores phone API (Melvin, 2026-11-23): same chart as the wall, for `/family/chores/` and `/d/<token>/chores/`.
// Auth is a family session or the display token (like meals/shopping). Ticks skip the wall's allowCheck gate.

export async function GET(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  const accountId = familyEditorAccountId(editor);
  return choresGet(req, accountId, (await loadConfig(accountId)).config);
}

export async function POST(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  if (!(await rateLimit(`chores:${familyEditorKey(editor)}`, 180, 60 * 60_000))) {
    return json({ error: "That's a lot of ticks. Try again later." }, 429);
  }
  const accountId = familyEditorAccountId(editor);
  return choresPost(req, accountId, (await loadConfig(accountId)).config, true);
}
