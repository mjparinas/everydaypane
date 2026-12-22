import "server-only";

import { createHash } from "node:crypto";

import { SCOPE_READ, SCOPE_WRITE, type AssistantConnection } from "@/lib/assistants";

import { memberRole, type MemberRole } from "./accounts";
import { cached } from "./cache";
import { randomToken, safeEqual, sha256 } from "./crypto";
import { query, run } from "./db";
import { fetchPublicHttps, publicHttpsUrl } from "./publicUrl";

// Sign-in for AI assistants (OAuth 2.1 for MCP, spec 2026-07-28). Clerk still says who the person is, on the consent
// page at /oauth/authorize/; this file hands the assistant its own short-lived token for that one person in that one
// household. Public clients only: PKCE (S256) instead of a client secret, refresh tokens that rotate, and only
// hashes stored. An app identifies itself with a Client ID Metadata Document (its client_id is an https address) or,
// for older apps, by registering first (RFC 7591).

export const CODE_MS = 5 * 60_000;
export const ACCESS_MS = 60 * 60_000;
export const REFRESH_MS = 90 * 86_400_000;
/** A retried refresh just after a rotation is a lost answer, not a stolen token. */
const RETRY_GRACE_MS = 60_000;
/** Connections per person; the oldest goes when a new one would pass it. */
const MAX_GRANTS = 10;

export interface OAuthClient {
  id: string;
  name: string;
  redirectUris: string[];
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

const parse = (raw: string): URL | null => {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
};

/** Where a sign-in may be sent back to: an https page, or a program listening on this computer. */
export function validRedirectUri(raw: string): boolean {
  const u = parse(raw);
  if (!u || u.hash || u.username || u.password) return false;
  return u.protocol === "https:" || (u.protocol === "http:" && LOOPBACK.has(u.hostname));
}

/** Exact match, except that a program on this computer may pick any port (RFC 8252). */
export function redirectAllowed(client: OAuthClient, uri: string): boolean {
  if (!validRedirectUri(uri)) return false;
  return client.redirectUris.some((allowed) => {
    if (allowed === uri) return true;
    const a = parse(allowed);
    const b = parse(uri);
    if (!a || !b || a.protocol !== "http:" || !LOOPBACK.has(a.hostname)) return false;
    return a.protocol === b.protocol && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search;
  });
}

const cleanName = (name: unknown) =>
  (typeof name === "string" ? name : "")
    // No control or text-direction characters in a name shown on the consent page.
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, 60);

function redirectList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 10) return null;
  const uris = value.filter((v): v is string => typeof v === "string" && v.length <= 500 && validRedirectUri(v));
  return uris.length === value.length ? uris : null;
}

const DOCUMENT_MAX = 20_000;
/** An app's document that can't be fetched again is trusted this long, then not at all: it may have dropped an address. */
const DOCUMENT_STALE_MS = 86_400_000;

/** Stops reading as soon as it's too big: anyone can name any address here without signing in. */
async function cappedText(r: Response): Promise<string> {
  const reader = r.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > DOCUMENT_MAX) {
      await reader.cancel();
      throw new Error("Client document too big");
    }
    text += decoder.decode(value, { stream: true });
  }
}

async function metadataDocumentClient(clientId: string): Promise<OAuthClient | null> {
  if (clientId.length > 500 || !publicHttpsUrl(clientId) || new URL(clientId).pathname === "/") return null;
  try {
    const { value, fetchedAt, stale } = await cached(`oauth-client:${sha256(clientId)}`, 60 * 60_000, async () => {
      const r = await fetchPublicHttps(clientId, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error("Bad client document");
      const text = await cappedText(r);
      const doc = JSON.parse(text) as { client_id?: unknown; client_name?: unknown; redirect_uris?: unknown };
      const redirectUris = redirectList(doc.redirect_uris);
      // The document has to name its own address, or anyone's file could claim to be anyone.
      if (doc.client_id !== clientId || !redirectUris) throw new Error("Bad client document");
      return { id: clientId, name: cleanName(doc.client_name) || new URL(clientId).hostname, redirectUris };
    });
    return stale && Date.now() - fetchedAt > DOCUMENT_STALE_MS ? null : value;
  } catch {
    return null;
  }
}

export async function findClient(clientId: string): Promise<OAuthClient | null> {
  if (/^https:\/\//i.test(clientId)) return metadataDocumentClient(clientId);
  const rows = await query<{ client_id: string; name: string; redirect_uris: string }>("SELECT * FROM oauth_clients WHERE client_id = ?", [
    clientId,
  ]);
  const row = rows[0];
  return row ? { id: row.client_id, name: row.name, redirectUris: JSON.parse(row.redirect_uris) as string[] } : null;
}

export async function registerClient(input: { client_name?: unknown; redirect_uris?: unknown }, now = Date.now()) {
  const redirectUris = redirectList(input.redirect_uris);
  if (!redirectUris) return null;
  const client = { id: `ep_app_${randomToken(16)}`, name: cleanName(input.client_name) || "An app", redirectUris };
  // Registrations nobody finished signing in with are cleared as new ones arrive.
  await run("DELETE FROM oauth_clients WHERE created_at < ? AND client_id NOT IN (SELECT client_id FROM oauth_grants)", [
    now - 30 * 86_400_000,
  ]);
  await run("INSERT INTO oauth_clients (client_id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)", [
    client.id,
    client.name,
    JSON.stringify(redirectUris),
    now,
  ]);
  return client;
}

/** The scopes to grant: reading always, adding unless the person switched it off or the app didn't ask. */
export function grantedScope(requested: string | null, allowWrite: boolean): string {
  const asked = new Set((requested ?? "").split(" ").filter(Boolean));
  const wantsWrite = asked.size === 0 || asked.has(SCOPE_WRITE) || !asked.has(SCOPE_READ);
  return allowWrite && wantsWrite ? `${SCOPE_READ} ${SCOPE_WRITE}` : SCOPE_READ;
}

export async function createCode(
  input: {
    accountId: string;
    email: string;
    person: string;
    client: OAuthClient;
    redirectUri: string;
    challenge: string;
    scope: string;
  },
  now = Date.now(),
): Promise<string> {
  const code = `ep_ac_${randomToken(32)}`;
  await run("DELETE FROM oauth_codes WHERE expires_at < ?", [now]);
  await run(
    `INSERT INTO oauth_codes (code_hash, account_id, email, person, client_id, client_name, redirect_uri, challenge, scope, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      sha256(code),
      input.accountId,
      input.email,
      input.person,
      input.client.id,
      input.client.name,
      input.redirectUri,
      input.challenge,
      input.scope,
      now + CODE_MS,
    ],
  );
  return code;
}

export interface Tokens {
  access_token: string;
  refresh_token: string;
  token_type: "Bearer";
  expires_in: number;
  scope: string;
}

export type TokenResult = { ok: true; tokens: Tokens } | { ok: false; error: "invalid_grant" };
const INVALID: TokenResult = { ok: false, error: "invalid_grant" };

// The refresh token names its connection, so any old one coming back is recognised, not only the last.
const mint = (grantId: string) => ({ access: `ep_at_${randomToken(32)}`, refresh: `ep_rt_${grantId}.${randomToken(32)}` });
const answer = (t: ReturnType<typeof mint>, scope: string): TokenResult => ({
  ok: true,
  tokens: { access_token: t.access, refresh_token: t.refresh, token_type: "Bearer", expires_in: ACCESS_MS / 1000, scope },
});

export const pkceChallenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");

type CodeRow = {
  account_id: string;
  email: string;
  person: string;
  client_id: string;
  client_name: string;
  redirect_uri: string;
  challenge: string;
  scope: string;
  expires_at: number;
};

export async function exchangeCode(
  input: { code: string; clientId: string; redirectUri: string; verifier: string },
  now = Date.now(),
): Promise<TokenResult> {
  // Deleting is how a code is claimed: it works once, whatever happens next.
  const rows = await query<CodeRow>("DELETE FROM oauth_codes WHERE code_hash = ? RETURNING *", [sha256(input.code)]);
  const code = rows[0];
  if (!code || Number(code.expires_at) < now) return INVALID;
  if (code.client_id !== input.clientId || code.redirect_uri !== input.redirectUri) return INVALID;
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(input.verifier) || !safeEqual(pkceChallenge(input.verifier), code.challenge)) return INVALID;
  const grantId = randomToken(9);
  const t = mint(grantId);
  // Connecting the same app again replaces its old connection.
  await run("DELETE FROM oauth_grants WHERE account_id = ? AND email = ? AND client_id = ?", [code.account_id, code.email, code.client_id]);
  await run(
    `INSERT INTO oauth_grants (id, account_id, email, person, client_id, client_name, scope, access_hash, access_expires_at,
       refresh_hash, refresh_expires_at, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      grantId,
      code.account_id,
      code.email,
      code.person,
      code.client_id,
      code.client_name,
      code.scope,
      sha256(t.access),
      now + ACCESS_MS,
      sha256(t.refresh),
      now + REFRESH_MS,
      now,
      now,
    ],
  );
  await run(
    `DELETE FROM oauth_grants WHERE account_id = ? AND email = ? AND id NOT IN
       (SELECT id FROM oauth_grants WHERE account_id = ? AND email = ? ORDER BY last_used_at DESC LIMIT ?)`,
    [code.account_id, code.email, code.account_id, code.email, MAX_GRANTS],
  );
  return answer(t, code.scope);
}

type GrantRow = {
  id: string;
  account_id: string;
  email: string;
  person: string;
  client_id: string;
  client_name: string;
  scope: string;
  access_expires_at: number;
  refresh_hash: string;
  refresh_expires_at: number;
  previous_refresh_hash: string | null;
  rotated_at: number | null;
  created_at: number;
  last_used_at: number;
};

export async function refreshTokens(input: { refreshToken: string; clientId: string }, now = Date.now()): Promise<TokenResult> {
  const hash = sha256(input.refreshToken);
  const id = /^ep_rt_([A-Za-z0-9_-]+)\./.exec(input.refreshToken)?.[1] ?? "";
  const rows = await query<GrantRow>("SELECT * FROM oauth_grants WHERE id = ?", [id]);
  const grant = rows[0];
  if (!grant || grant.client_id !== input.clientId) return INVALID;
  if (grant.refresh_hash !== hash) {
    // An old refresh token used again means someone else has a copy: end the connection.
    const retry = grant.previous_refresh_hash === hash && now - Number(grant.rotated_at ?? 0) <= RETRY_GRACE_MS;
    if (!retry) await run("DELETE FROM oauth_grants WHERE id = ?", [grant.id]);
    return INVALID;
  }
  if (Number(grant.refresh_expires_at) < now || !(await memberRole(grant.account_id, grant.email))) return INVALID;
  const t = mint(grant.id);
  const rotated = await run(
    `UPDATE oauth_grants SET access_hash = ?, access_expires_at = ?, refresh_hash = ?, refresh_expires_at = ?,
       previous_refresh_hash = ?, rotated_at = ?, last_used_at = ? WHERE id = ? AND refresh_hash = ?`,
    [sha256(t.access), now + ACCESS_MS, sha256(t.refresh), now + REFRESH_MS, hash, now, now, grant.id, hash],
  );
  return rotated === 1 ? answer(t, grant.scope) : INVALID;
}

export interface AssistantSession {
  grantId: string;
  accountId: string;
  email: string;
  person: string;
  app: string;
  role: MemberRole;
  canWrite: boolean;
}

/** The person behind an access token, only while they're still in that household. */
export async function sessionForToken(token: string, now = Date.now()): Promise<AssistantSession | null> {
  if (!token.startsWith("ep_at_")) return null;
  const rows = await query<GrantRow>("SELECT * FROM oauth_grants WHERE access_hash = ?", [sha256(token)]);
  const g = rows[0];
  if (!g || Number(g.access_expires_at) < now) return null;
  const role = await memberRole(g.account_id, g.email);
  if (!role) return null;
  // Settings shows when it was last used; a write a minute is plenty.
  if (now - Number(g.last_used_at) > 60_000) await run("UPDATE oauth_grants SET last_used_at = ? WHERE id = ?", [now, g.id]);
  return {
    grantId: g.id,
    accountId: g.account_id,
    email: g.email,
    person: g.person,
    app: g.client_name,
    role,
    canWrite: g.scope.split(" ").includes(SCOPE_WRITE),
  };
}

/** RFC 7009: the app signing itself out, with either token. */
export async function revokeToken(token: string): Promise<void> {
  const hash = sha256(token);
  await run("DELETE FROM oauth_grants WHERE access_hash = ? OR refresh_hash = ?", [hash, hash]);
}

/** An admin sees the household's connections; anyone else sees their own. */
export async function listConnections(who: { accountId: string; email: string; role: MemberRole }): Promise<AssistantConnection[]> {
  const admin = who.role === "admin";
  const rows = await query<GrantRow>(
    `SELECT * FROM oauth_grants WHERE account_id = ? AND refresh_expires_at > ? ${admin ? "" : "AND email = ?"} ORDER BY created_at DESC`,
    admin ? [who.accountId, Date.now()] : [who.accountId, Date.now(), who.email],
  );
  return rows.map((g) => ({
    id: g.id,
    app: g.client_name,
    person: g.person,
    mine: g.email === who.email,
    canWrite: g.scope.split(" ").includes(SCOPE_WRITE),
    createdAt: Number(g.created_at),
    lastUsedAt: Number(g.last_used_at),
  }));
}

export async function disconnect(who: { accountId: string; email: string; role: MemberRole }, id: string): Promise<boolean> {
  const admin = who.role === "admin";
  return (
    (await run(
      `DELETE FROM oauth_grants WHERE id = ? AND account_id = ? ${admin ? "" : "AND email = ?"}`,
      admin ? [id, who.accountId] : [id, who.accountId, who.email],
    )) === 1
  );
}
