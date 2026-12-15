import "server-only";

import { requestSession, type Session } from "./auth";
import { deviceForToken, type Device } from "./devices";
import { displayCookieFromRequest } from "./displayAuth";

export { requestSession };

/** Who may read dashboard data: a display (token header or short-lived cookie) or a signed-in admin. */
export type Viewer = { kind: "device"; device: Device } | { kind: "person"; session: Session };

/**
 * A display device, or an admin (for the live preview). Family sessions stay on `/family/` and the meals/shopping/
 * messages APIs — they must not drive Home Assistant, cameras or tasks through `/api/display/`.
 *
 * Order matters for multi-tenant isolation (Melvin, 2026-11-23): the wall sends `x-display-token` and wins first.
 * An admin session must beat a leftover `ep_display` cookie — otherwise the household live preview keeps serving
 * another account's calendars and photos after you sign into a different household on the same browser.
 *
 * Legacy `?t=` query tokens are no longer accepted (they land in CDN/access logs); use `x-display-token` or `ep_display`.
 */
export async function viewerFor(req: Request): Promise<Viewer | null> {
  const token = req.headers.get("x-display-token");
  if (token) {
    const device = await deviceForToken(token);
    return device ? { kind: "device", device } : null;
  }
  const session = await requestSession(req);
  if (session?.role === "admin") return { kind: "person", session };
  const fromCookie = await displayCookieFromRequest(req);
  if (fromCookie) return { kind: "device", device: fromCookie };
  return null;
}

export async function adminFor(req: Request): Promise<Session | null> {
  const session = await requestSession(req);
  return session?.role === "admin" ? session : null;
}

/** The household id for a display or signed-in admin. */
export function accountIdOf(viewer: Viewer): string {
  return viewer.kind === "device" ? viewer.device.accountId : viewer.session.accountId;
}
