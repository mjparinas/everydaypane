import { loadConfig } from "@/server/config";
import { rateLimit } from "@/server/db";
import { allowFamilyMutation, familyEditorAccountId, familyEditorFor, familyEditorKey } from "@/server/familyAuth";
import { json, paymentRequired, unauthorized } from "@/server/http";
import { requirePaidPlan } from "@/server/planGates";
import { addShoppingFromMeals } from "@/server/shopping";

// "Add from this week's meals" (Melvin, 2026-11-22): each distinct meal for the next seven days that isn't already open.

export async function POST(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  const accountId = familyEditorAccountId(editor);
  const gate = await requirePaidPlan(accountId, "shopping");
  if (!gate.ok) return paymentRequired(gate.error);
  const key = familyEditorKey(editor);
  if (!(await rateLimit(`shopping:${key}`, 180, 60 * 60_000))) return json({ error: "That's a lot of items. Try again later." }, 429);
  const added = await addShoppingFromMeals(accountId, (await loadConfig(accountId)).config, key);
  return json({ added });
}
