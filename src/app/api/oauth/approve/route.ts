import { z } from "zod";

import { createCode, grantedScope } from "@/server/assistantAuth";
import { checkAuthorize, redirectBack } from "@/server/assistantAuthorize";
import { connectionName } from "@/server/assistantPerson";
import { loadConfig } from "@/server/config";
import { rateLimit } from "@/server/db";
import { allowSessionMutation, json, paymentRequired, readJson, unauthorized } from "@/server/http";
import { switchedOff } from "@/server/oauthHttp";
import { requirePaidPlan } from "@/server/planGates";
import { requestSession } from "@/server/viewer";

// The Allow and Don't Allow buttons on /oauth/authorize/. Our own page only, signed in.

const body = z.object({ query: z.string().max(4_000), allow: z.boolean(), write: z.boolean() });

export async function POST(req: Request) {
  const off = await switchedOff();
  if (off) return off;
  const session = await requestSession(req);
  if (!session) return unauthorized();
  if (!allowSessionMutation(req, session)) return json({ error: "Not allowed" }, 403);
  const parsed = body.safeParse(await readJson(req, 8_000).catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  const check = await checkAuthorize(new URLSearchParams(parsed.data.query));
  if (check.kind === "refused") return json({ error: check.reason }, 400);
  if (check.kind === "error") return json({ redirect: check.redirect });
  const { client, redirectUri, challenge, scope, state } = check.request;
  if (!parsed.data.allow) return json({ redirect: redirectBack(redirectUri, { error: "access_denied" }, state) });
  const gate = await requirePaidPlan(session.accountId, "assistants");
  if (!gate.ok) return paymentRequired(gate.error);
  if (!(await rateLimit(`oauth-approve:${session.email}`, 30, 60 * 60_000))) return json({ error: "Try again later." }, 429);
  const { config } = await loadConfig(session.accountId);
  const code = await createCode({
    accountId: session.accountId,
    email: session.email,
    person: connectionName(session, config),
    client,
    redirectUri,
    challenge,
    scope: grantedScope(scope, parsed.data.write),
  });
  return json({ redirect: redirectBack(redirectUri, { code }, state) });
}
