import "server-only";

import { SITE_URL } from "@/lib/site";

import { findClient, redirectAllowed, type OAuthClient } from "./assistantAuth";

// Checking an authorization request, for both the consent page and its Allow button.

export interface AuthorizeRequest {
  client: OAuthClient;
  redirectUri: string;
  challenge: string;
  scope: string | null;
  state: string | null;
}

export type AuthorizeCheck =
  | { kind: "ok"; request: AuthorizeRequest }
  /** Can't trust where to send them back: say so on our own page. */
  | { kind: "refused"; reason: string }
  /** The app asked wrongly: send it its error. */
  | { kind: "error"; redirect: string };

/** The redirect back to the app, always saying who we are (RFC 9207). */
export function redirectBack(redirectUri: string, params: Record<string, string>, state: string | null): string {
  const u = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  if (state) u.searchParams.set("state", state);
  u.searchParams.set("iss", SITE_URL);
  return u.toString();
}

export async function checkAuthorize(params: URLSearchParams): Promise<AuthorizeCheck> {
  const client = await findClient(params.get("client_id") ?? "");
  if (!client) return { kind: "refused", reason: "Everydaypane doesn't recognise the app that sent you here." };
  const redirectUri = params.get("redirect_uri") ?? "";
  if (!redirectAllowed(client, redirectUri))
    return { kind: "refused", reason: "The address this app wants you sent back to isn't one it registered." };
  const state = params.get("state");
  const fail = (error: string) => ({ kind: "error" as const, redirect: redirectBack(redirectUri, { error }, state) });
  if (params.get("response_type") !== "code") return fail("unsupported_response_type");
  const challenge = params.get("code_challenge") ?? "";
  if (params.get("code_challenge_method") !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(challenge)) return fail("invalid_request");
  const resource = params.get("resource");
  // The token is only good for our own assistant address.
  if (resource && !resource.startsWith(SITE_URL)) return fail("invalid_target");
  return { kind: "ok", request: { client, redirectUri, challenge, scope: params.get("scope"), state } };
}
