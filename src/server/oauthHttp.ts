import "server-only";

import { featureFlag } from "@/lib/featureFlags";

import { featureOn } from "./featureFlags";
import { json, notFound } from "./http";

// The endpoints an assistant calls from its own servers or from another page. They carry no cookies, so any origin
// may call them.

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version, mcp-method, mcp-name",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "WWW-Authenticate",
};

export const open = (body: unknown, status = 200) => json(body, status, CORS);
export const preflight = () => new Response(null, { status: 204, headers: CORS });

export const assistantsOn = () => featureOn(featureFlag("assistants"));

/** The 404 an assistant gets while staff have the feature switched off. */
export async function switchedOff(): Promise<Response | null> {
  return (await assistantsOn()) ? null : notFound();
}

/** Token and revoke requests are forms (RFC 6749). */
export async function readForm(req: Request): Promise<URLSearchParams> {
  const body = await req.text();
  return new URLSearchParams(body.length > 8_000 ? "" : body);
}
