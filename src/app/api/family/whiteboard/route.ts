import { allowFamilyMutation, familyEditorAccountId, familyEditorFor } from "@/server/familyAuth";
import { json, unauthorized } from "@/server/http";
import { whiteboardGet, whiteboardPost } from "@/server/whiteboardApi";

// Shared kitchen whiteboard for the companion / family phones (Melvin, 2026-11-29). Same board as the wall.

export async function GET(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  return whiteboardGet(req, familyEditorAccountId(editor));
}

export async function POST(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  return whiteboardPost(req, familyEditorAccountId(editor));
}
