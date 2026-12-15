import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { authTestMode, clerkConfigured, TEST_SESSION_COOKIE } from "@/lib/authFlags";
import { nameCase } from "@/lib/titleCase";

import { accountsForEmail, type MemberRole } from "./accounts";
import { env } from "./env";

// Household identity via Clerk (Melvin, 2026-11-24). Turso `account_members` stays the source of truth for
// household membership and admin|family roles. Wall QR unlock (`ep_wall` / `ep_display`) is separate and unchanged.
// AUTH_TEST_MODE / Vitest use a signed `ep_test_session` cookie so CI and unit tests need no Clerk keys.

export { authTestMode, clerkConfigured, TEST_SESSION_COOKIE };
/** @deprecated Prefer Clerk; kept only so e2e cookie helpers can rename cleanly. */
export const SESSION_COOKIE = TEST_SESSION_COOKIE;
/** Which household an email with several memberships is acting as (Path=/). */
export const ACCOUNT_COOKIE = "ep_account";

export type Role = MemberRole;
export interface Session {
  email: string;
  role: Role;
  accountId: string;
  /** The person's own name from their Clerk profile, when they gave one (Melvin, 2026-11-27: show my name, not my email). */
  name?: string;
}

/** A Clerk user's display name: full name, else first and last, else username; never the email. */
export function clerkDisplayName(
  user: { fullName?: string | null; firstName?: string | null; lastName?: string | null; username?: string | null } | null | undefined,
): string | undefined {
  if (!user) return undefined;
  const full =
    user.fullName?.trim() ||
    [user.firstName, user.lastName]
      .map((p) => p?.trim() ?? "")
      .filter(Boolean)
      .join(" ");
  const name = full || user.username?.trim() || "";
  // Title-cased for the header and avatar initials (Melvin, 2026-11-28); Clerk keeps what was typed.
  return name ? nameCase(name) : undefined;
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

function testSessionKey(): Buffer {
  const secret = env.sessionSecret();
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return createHmac("sha256", secret).update("ep-test-session").digest();
}

function signTestPayload(payload: string): string {
  return createHmac("sha256", testSessionKey()).update(payload).digest("base64url");
}

export function encodeTestSession(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
  return `${payload}.${signTestPayload(payload)}`;
}

export function decodeTestSession(value: string | undefined): Session | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const payload = value.slice(0, dot);
  const sig = value.slice(dot + 1);
  const expected = signTestPayload(payload);
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const raw = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<Session>;
    if (typeof raw.email !== "string" || typeof raw.accountId !== "string") return null;
    if (raw.role !== "admin" && raw.role !== "family") return null;
    return {
      email: raw.email.toLowerCase(),
      role: raw.role,
      accountId: raw.accountId,
      ...(typeof raw.name === "string" && raw.name.trim() ? { name: raw.name.trim() } : {}),
    };
  } catch {
    return null;
  }
}

export function testSessionCookie(session: Session): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${TEST_SESSION_COOKIE}=${encodeTestSession(session)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86_400}${secure}`;
}

export const clearedTestSessionCookie = () => `${TEST_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

/** @deprecated Use testSessionCookie in AUTH_TEST_MODE. */
export const sessionCookie = testSessionCookie;
export const clearedSessionCookie = clearedTestSessionCookie;

/**
 * Resolves which household an email acts as. When they belong to more than one, the first still-valid id in
 * `preferredAccountIds` (session, `ep_account`, Clerk metadata) wins; otherwise admins-first order.
 */
export async function sessionFromEmail(email: string, ...preferredAccountIds: (string | null | undefined)[]): Promise<Session | null> {
  const e = email.trim().toLowerCase();
  const members = await accountsForEmail(e);
  if (!members.length) return null;
  let membership = members[0]!;
  for (const id of preferredAccountIds) {
    const want = id?.trim();
    if (!want) continue;
    const hit = members.find((m) => m.accountId === want);
    if (hit) {
      membership = hit;
      break;
    }
  }
  return { email: membership.email, role: membership.role, accountId: membership.accountId };
}

export function accountCookieHeader(accountId: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${ACCOUNT_COOKIE}=${encodeURIComponent(accountId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86_400}${secure}`;
}

export const clearedAccountCookie = () => `${ACCOUNT_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

function emailFromClerkUser(user: {
  primaryEmailAddress?: { emailAddress?: string | null } | null;
  primaryEmailAddressId?: string | null;
  emailAddresses: { id: string; emailAddress: string }[];
}): string | null {
  const email =
    user.primaryEmailAddress?.emailAddress?.toLowerCase() ??
    user.emailAddresses.find((a) => a.id === user.primaryEmailAddressId)?.emailAddress?.toLowerCase() ??
    user.emailAddresses[0]?.emailAddress?.toLowerCase();
  return email ?? null;
}

async function clerkSession(preferredAccountId?: string | null): Promise<Session | null> {
  if (!clerkConfigured()) return null;
  const { auth, currentUser } = await import("@clerk/nextjs/server");
  const { userId } = await auth();
  if (!userId) return null;
  const user = await currentUser();
  if (!user) return null;
  const email = emailFromClerkUser(user);
  if (!email) return null;
  const meta = user.publicMetadata?.accountId;
  const fromMeta = typeof meta === "string" ? meta : null;
  const session = await sessionFromEmail(email, preferredAccountId, fromMeta);
  const name = clerkDisplayName(user);
  return session && name ? { ...session, name } : session;
}

/** Re-checks a test cookie's membership, keeping the name and preferred household it carries (test mode only). */
async function fromTestSession(test: Session, preferredAccountId?: string | null): Promise<Session | null> {
  const session = await sessionFromEmail(test.email, test.accountId, preferredAccountId);
  return session && test.name ? { ...session, name: test.name } : session;
}

function preferredAccountFromReq(req: Request | undefined): string | null {
  if (!req) return null;
  const raw = readCookie(req, ACCOUNT_COOKIE);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw).trim() || null;
  } catch {
    return raw.trim() || null;
  }
}

/**
 * Capacitor / mobile clients send `Authorization: Bearer <session JWT>` (or the signed test payload in AUTH_TEST_MODE).
 * Melvin, 2026-11-29: phone remote.
 */
async function bearerSession(req: Request): Promise<Session | null> {
  const header = req.headers.get("authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match?.[1]) return null;
  const token = match[1].trim();
  if (!token) return null;

  const preferred = preferredAccountFromReq(req);

  if (authTestMode()) {
    const fromTest = decodeTestSession(token);
    if (fromTest) return sessionFromEmail(fromTest.email, fromTest.accountId, preferred);
  }

  if (!clerkConfigured()) return null;
  try {
    const { createClerkClient, verifyToken } = await import("@clerk/backend");
    const secretKey = env.clerkSecretKey();
    const publishableKey = env.clerkPublishableKey();
    if (!secretKey || !publishableKey) return null;

    // Prefer authenticateRequest when the full Request is available (handles session cookies + Bearer).
    const clerk = createClerkClient({ secretKey });
    try {
      const state = await clerk.authenticateRequest(req, { publishableKey });
      if (state.isAuthenticated) {
        const auth = state.toAuth();
        const userId = auth.userId;
        if (userId) {
          const user = await clerk.users.getUser(userId);
          const email = emailFromClerkUser(user);
          const meta = user.publicMetadata?.accountId;
          const fromMeta = typeof meta === "string" ? meta : null;
          if (email) return sessionFromEmail(email, preferred, fromMeta);
        }
      }
    } catch {
      // Fall through to raw JWT verify for Cap HTTP clients that only send Bearer.
    }

    const payload = await verifyToken(token, { secretKey });
    const userId = typeof payload.sub === "string" ? payload.sub : null;
    if (!userId) return null;
    const user = await clerk.users.getUser(userId);
    const email = emailFromClerkUser(user);
    const meta = user.publicMetadata?.accountId;
    const fromMeta = typeof meta === "string" ? meta : null;
    if (!email) return null;
    return sessionFromEmail(email, preferred, fromMeta);
  } catch {
    return null;
  }
}

/**
 * Resolves the household session for the current request.
 * Prefers Clerk when configured; in AUTH_TEST_MODE / Vitest accepts a signed test cookie.
 * Capacitor companions may send Bearer (Melvin, 2026-11-29).
 */
export async function requestSession(req?: Request): Promise<Session | null> {
  const preferred = preferredAccountFromReq(req);
  if (req) {
    const fromBearer = await bearerSession(req);
    if (fromBearer) return fromBearer;
  }

  if (authTestMode() && req) {
    const fromTest = decodeTestSession(readCookie(req, TEST_SESSION_COOKIE));
    if (fromTest) {
      // Re-check membership so removing someone still signs them out; honour their accountId / ep_account.
      return fromTestSession(fromTest, preferred);
    }
  }

  try {
    return await clerkSession(preferred);
  } catch {
    if (authTestMode() && req) {
      const fromTest = decodeTestSession(readCookie(req, TEST_SESSION_COOKIE));
      return fromTest ? fromTestSession(fromTest, preferred) : null;
    }
    return null;
  }
}

/** Page helpers that previously read `ep_session` from cookies(). */
export async function sessionFor(_cookieValue?: string): Promise<Session | null> {
  if (authTestMode() && _cookieValue) {
    const fromTest = decodeTestSession(_cookieValue);
    if (fromTest) return fromTestSession(fromTest);
  }
  try {
    return await clerkSession();
  } catch {
    return null;
  }
}

export async function signedInEmail(req?: Request): Promise<string | null> {
  const session = await requestSession(req);
  if (session) return session.email;
  if (!clerkConfigured()) return null;
  try {
    const { auth, currentUser } = await import("@clerk/nextjs/server");
    const { userId } = await auth();
    if (!userId) return null;
    const user = await currentUser();
    return user?.primaryEmailAddress?.emailAddress?.toLowerCase() ?? user?.emailAddresses[0]?.emailAddress?.toLowerCase() ?? null;
  } catch {
    return null;
  }
}

export async function endSession(cookieValue?: string): Promise<void> {
  void cookieValue;
  // Clerk sessions are ended via clerkClient.sessions.revokeSession / signOut() on the client.
  // Test cookies are cleared by Set-Cookie Max-Age=0 from the sign-out route.
}

/**
 * Issues a test-mode session for an existing household member (CI / Vitest only).
 */
export async function issueTestSession(email: string): Promise<Session | null> {
  if (!authTestMode()) return null;
  return sessionFromEmail(email.trim().toLowerCase());
}

/** Server pages: Clerk when configured, else the signed test cookie from `cookies()`. */
export async function currentHouseholdSession(cookieValue?: string): Promise<Session | null> {
  if (authTestMode() && cookieValue) {
    const fromTest = decodeTestSession(cookieValue);
    if (fromTest) return fromTestSession(fromTest);
  }
  return requestSession();
}
