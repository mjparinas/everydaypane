import { z } from "zod";

import { allowFamilyMutation, familyEditorAccountId, familyEditorFor, familyEditorIsAdmin, familyEditorKey } from "@/server/familyAuth";
import { forbidden, json, notFound, paymentRequired, readJson, unauthorized } from "@/server/http";
import { pinMessage, removeMessage } from "@/server/messages";
import { requirePaidPlan } from "@/server/planGates";

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  const accountId = familyEditorAccountId(editor);
  const gate = await requirePaidPlan(accountId, "messages");
  if (!gate.ok) return paymentRequired(gate.error);
  const result = await removeMessage(accountId, (await ctx.params).id, {
    email: familyEditorKey(editor),
    admin: familyEditorIsAdmin(editor),
  });
  if (result === "not-found") return notFound();
  if (result === "forbidden") return forbidden();
  return json({ ok: true });
}

const patch = z.object({ pinned: z.boolean() });

/** Pinning keeps a note at the top of every board. Admins only (not the kitchen edit link). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const editor = await familyEditorFor(req);
  if (!editor) return unauthorized();
  if (!allowFamilyMutation(req, editor)) return json({ error: "Not allowed" }, 403);
  if (!familyEditorIsAdmin(editor)) return forbidden();
  const accountId = familyEditorAccountId(editor);
  const gate = await requirePaidPlan(accountId, "messages");
  if (!gate.ok) return paymentRequired(gate.error);
  const parsed = patch.safeParse(await readJson(req, 1_000).catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  return (await pinMessage(accountId, (await ctx.params).id, parsed.data.pinned)) ? json({ ok: true }) : notFound();
}
