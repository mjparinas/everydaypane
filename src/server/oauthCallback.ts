import "server-only";

import { readCookie } from "./auth";
import { safeEqual } from "./crypto";
import { unauthorized } from "./http";
import { adminFor } from "./viewer";

// The way back from every provider's consent screen (Google, Microsoft, Todoist, Oura, Fitbit, Slack, music, smart
// home and photo services). The one-time state in a cookie must match the one the provider sends back, so nobody can
// trick an admin's browser into connecting someone else's account. The admin lands back on `/household/` with
// `?<query>=<result>` (connected, cancelled, expired, failed or what `afterConnect` says) for the panel to show.

export interface OAuthCallback {
  /** The query name the household panel reads the result from (`?google=connected`). */
  query: string;
  /** Where on the household page to land, e.g. `#settings/photos`. */
  hash: string;
  stateCookie: string;
  /** A Set-Cookie value that clears the state cookie, sent with every answer. */
  clearCookie?: string;
  /** Logged with the error when connecting fails; nothing is logged without it. */
  logName?: string;
  /** Trades the code for tokens and stores them. */
  connect: (accountId: string, code: string, origin: string) => Promise<unknown>;
  /** Runs once connected; a result it returns replaces "connected". */
  afterConnect?: (accountId: string) => Promise<string | undefined>;
}

export async function finishOAuthCallback(req: Request, o: OAuthCallback): Promise<Response> {
  const session = await adminFor(req);
  if (!session) return unauthorized();
  const url = new URL(req.url);
  const back = (result: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: `/household/?${o.query}=${result}${o.hash}`,
        ...(o.clearCookie ? { "Set-Cookie": o.clearCookie } : {}),
        "Cache-Control": "no-store",
      },
    });

  const state = url.searchParams.get("state") ?? "";
  const expected = readCookie(req, o.stateCookie) ?? "";
  if (!state || !expected || !safeEqual(state, expected)) return back("expired");
  const code = url.searchParams.get("code");
  if (!code) return back("cancelled");

  try {
    await o.connect(session.accountId, code, url.origin);
  } catch (error) {
    if (o.logName) console.error(`${o.logName} connection failed`, error);
    return back("failed");
  }
  return back((await o.afterConnect?.(session.accountId)) ?? "connected");
}
