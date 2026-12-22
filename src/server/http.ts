import "server-only";

import { ConfigCorruptError } from "./config";

export const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export const notFound = () => json({ error: "Not found" }, 404);
export const unauthorized = () => json({ error: "Sign in first" }, 401);
export const forbidden = () => json({ error: "Not allowed" }, 403);
export const paymentRequired = (error: string) => json({ error, upgrade: true }, 402);

/** Wall feeds when account_config JSON no longer parses — open Household Settings to repair. */
export const configCorrupt = () =>
  json({ error: "The saved dashboard settings aren't valid. Open Household Settings to repair them.", corrupt: true }, 503);

/** Runs a display handler; turns ConfigCorruptError into a stable 503 instead of an unhandled 500. */
export async function withDisplayConfig<T>(run: () => Promise<T>): Promise<T | Response> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ConfigCorruptError) return configCorrupt();
    throw e;
  }
}

function httpHostMatches(reqUrl: string, other: string): boolean {
  try {
    const u = new URL(reqUrl);
    const o = new URL(other);
    // Capacitor (`capacitor://localhost`) shares the host string "localhost" — never treat custom schemes as our site.
    if (o.protocol !== "http:" && o.protocol !== "https:") return false;
    return o.host === u.host;
  } catch {
    return false;
  }
}

/** Requests that change something must come from our own pages (no cross-site form posts). */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (origin) return httpHostMatches(req.url, origin);
  // Older WebViews (kitchen panels) often omit Origin on same-origin POSTs. Sec-Fetch-Site is the modern signal;
  // Referer host is the fallback so phone-unlock QR can still start on those screens.
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  const referer = req.headers.get("referer");
  return Boolean(referer && httpHostMatches(req.url, referer));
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

/** The caller's address. Cloudflare sets CF-Connecting-IP itself, so that value can be trusted. */
export const clientIp = (req: Request) =>
  req.headers.get("cf-connecting-ip")?.trim() || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

export async function readJson(req: Request, maxBytes = 512_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("Too large");
  return JSON.parse(text) as unknown;
}
