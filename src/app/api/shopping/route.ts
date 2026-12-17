import { z } from "zod";

import { SHOPPING_CATEGORIES } from "@/lib/shopping";
import { rateLimit } from "@/server/db";
import { allowFamilyMutation, familyEditorAccountId, familyEditorFor, familyEditorKey } from "@/server/familyAuth";
import { json, paymentRequired, readJson, unauthorized } from "@/server/http";
import { requirePaidPlan } from "@/server/planGates";
import { addShoppingItem, clearDoneShopping, ITEM_MAX, listShopping } from "@/server/shopping";

// The family shopping list, for anyone signed in or a phone on `/d/<token>/edit/`.

const WRITES_PER_HOUR = 180;
const limited = (key: string) => rateLimit(`shopping:${key}`, WRITES_PER_HOUR, 60 * 60_000);
const tooMany = () => json({ error: "That's a lot of items. Try again later." }, 429);

export async function GET(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  const accountId = familyEditorAccountId(editor);
  const gate = await requirePaidPlan(accountId, "shopping");
  if (!gate.ok) return paymentRequired(gate.error);
  return json(await listShopping(accountId));
}

const body = z.object({
  text: z.string().trim().min(1, "Write an item").max(ITEM_MAX, `Keep it under ${ITEM_MAX} characters`),
  // Left out, the aisle is reused from the last time this item was added, or guessed from its words.
  category: z.enum(SHOPPING_CATEGORIES).optional(),
  low: z.boolean().optional(),
});

export async function POST(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  const accountId = familyEditorAccountId(editor);
  const gate = await requirePaidPlan(accountId, "shopping");
  if (!gate.ok) return paymentRequired(gate.error);
  const key = familyEditorKey(editor);
  if (!(await limited(key))) return tooMany();
  const parsed = body.safeParse(await readJson(req, 1_000).catch(() => null));
  if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Bad request" }, 400);
  const result = await addShoppingItem(accountId, {
    text: parsed.data.text,
    by: key,
    category: parsed.data.category,
    low: parsed.data.low,
  });
  if (!result.ok) {
    const message = result.error === "full" ? "The list is full (100 items). Tick some off or remove them." : "Write an item";
    return json({ error: message }, 400);
  }
  return json({ item: result.item }, 201);
}

/** Deletes bought items (`?done=1`). Open items stay. */
export async function DELETE(req: Request) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  if (new URL(req.url).searchParams.get("done") !== "1") return json({ error: "Bad request" }, 400);
  const accountId = familyEditorAccountId(editor);
  const gate = await requirePaidPlan(accountId, "shopping");
  if (!gate.ok) return paymentRequired(gate.error);
  if (!(await limited(familyEditorKey(editor)))) return tooMany();
  return json({ ok: true, removed: await clearDoneShopping(accountId) });
}
