import "server-only";

export const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export const notFound = () => json({ error: "Not found" }, 404);
export const unauthorized = () => json({ error: "Sign in first" }, 401);
export const forbidden = () => json({ error: "Not allowed" }, 403);

/** Requests that change something must come from our own pages (no cross-site form posts). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.headers.get("sec-fetch-site") === "same-origin";
  try {
    const o = new URL(origin);
    const u = new URL(req.url);
    // Capacitor (`capacitor://localhost`) shares the host string "localhost" — never treat custom schemes as our site.
    if (o.protocol !== "http:" && o.protocol !== "https:") return false;
    return o.host === u.host;
  } catch {
    return false;
  }
}

/**
 * Mutations from the Capacitor companion are not same-origin (`capacitor://` or Bearer).
 * Require a verified household session, and never open cookie CSRF from arbitrary sites.
 * Melvin, 2026-11-29: wall OS / phone remote.
 */
export function allowSessionMutation(req: Request, session: { email: string } | null | undefined): boolean {
  if (sameOrigin(req)) return true;
  if (!session?.email) return false;
  const origin = req.headers.get("origin") ?? "";
  if (origin.startsWith("capacitor://") || origin.startsWith("ionic://")) return true;
  const auth = req.headers.get("authorization") ?? "";
  return auth.toLowerCase().startsWith("bearer ");
}

/** The caller's address. Vercel sets x-forwarded-for itself, so its first entry can be trusted there. */
export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

export async function readJson(req: Request, maxBytes = 512_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("Too large");
  return JSON.parse(text) as unknown;
}
