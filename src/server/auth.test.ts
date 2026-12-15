import { describe, expect, it } from "vitest";

import { useTestServer } from "@/test/server";

import { createAccount, upsertMember } from "./accounts";
import {
  ACCOUNT_COOKIE,
  clerkDisplayName,
  decodeTestSession,
  encodeTestSession,
  issueTestSession,
  requestSession,
  sessionFromEmail,
  testSessionCookie,
} from "./auth";
import { allowFamilyMutation, familyEditorFor } from "./familyAuth";
import { allowSessionMutation, sameOrigin } from "./http";

describe("Clerk-backed household sessions (test cookie)", () => {
  useTestServer();

  it("issues a signed test session for seeded admins", async () => {
    const session = await issueTestSession("admin@example.com");
    expect(session?.role).toBe("admin");
    expect(session?.accountId).toBeTruthy();
    const cookie = testSessionCookie(session!);
    const value = cookie.split("=")[1]?.split(";")[0] ?? "";
    expect(decodeTestSession(value)?.email).toBe("admin@example.com");
  });

  it("re-reads membership on requestSession so family stays family", async () => {
    const session = await issueTestSession("kid@example.com");
    expect(session?.role).toBe("family");
    const header = testSessionCookie(session!).split(";")[0] ?? "";
    const resolved = await requestSession(new Request("http://localhost/", { headers: { cookie: header, origin: "http://localhost" } }));
    expect(resolved?.role).toBe("family");
  });

  it("rejects a tampered test cookie", () => {
    const session = { email: "admin@example.com", role: "admin" as const, accountId: "acct_x" };
    const token = encodeTestSession(session);
    const [payload] = token.split(".");
    expect(decodeTestSession(`${payload}.tampered`)).toBeNull();
  });

  it("creates a Free household on signup then issues a session", async () => {
    await createAccount("New home", "fresh@example.com");
    const session = await sessionFromEmail("fresh@example.com");
    expect(session?.role).toBe("admin");
    expect(session?.email).toBe("fresh@example.com");
  });

  it("honours a preferred household when the email belongs to more than one", async () => {
    const a = await createAccount("Home A", "multi@example.com");
    const b = await createAccount("Home B", "other-admin@example.com");
    await upsertMember(b.id, "multi@example.com", "family");
    const first = await sessionFromEmail("multi@example.com");
    expect(first?.accountId).toBe(a.id);
    expect(first?.role).toBe("admin");
    const preferred = await sessionFromEmail("multi@example.com", b.id);
    expect(preferred?.accountId).toBe(b.id);
    expect(preferred?.role).toBe("family");
    const cookie = `${ACCOUNT_COOKIE}=${encodeURIComponent(b.id)}`;
    const session = await issueTestSession("multi@example.com");
    const header = testSessionCookie({ ...session!, accountId: a.id }).split(";")[0] ?? "";
    const resolved = await requestSession(
      new Request("http://localhost/", { headers: { cookie: `${header}; ${cookie}`, origin: "http://localhost" } }),
    );
    // Test session accountId wins over ep_account when still a member.
    expect(resolved?.accountId).toBe(a.id);
    // Stale session accountId falls through to ep_account.
    const viaCookie = await requestSession(
      new Request("http://localhost/", {
        headers: {
          cookie: `${testSessionCookie({ ...session!, accountId: "acct_gone" }).split(";")[0]}; ${cookie}`,
          origin: "http://localhost",
        },
      }),
    );
    expect(viaCookie?.accountId).toBe(b.id);
  });

  it("returns null for strangers", async () => {
    expect(await issueTestSession("stranger@example.com")).toBeNull();
  });

  it("accepts a Bearer test session for the Capacitor companion", async () => {
    const session = await issueTestSession("admin@example.com");
    expect(session).toBeTruthy();
    const token = encodeTestSession(session!);
    const resolved = await requestSession(
      new Request("http://localhost/api/shopping/", {
        headers: { authorization: `Bearer ${token}`, origin: "capacitor://localhost" },
      }),
    );
    expect(resolved?.email).toBe("admin@example.com");
    expect(resolved?.role).toBe("admin");
  });

  it("allows session mutations from a cross-origin companion when signed in", async () => {
    const session = await issueTestSession("kid@example.com");
    const token = encodeTestSession(session!);
    const req = new Request("http://localhost/api/shopping/", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, origin: "capacitor://localhost", "content-type": "application/json" },
      body: "{}",
    });
    expect(sameOrigin(req)).toBe(false);
    expect(allowSessionMutation(req, session)).toBe(true);
    const editor = await familyEditorFor(req);
    expect(editor?.kind).toBe("session");
    expect(editor && allowFamilyMutation(req, editor)).toBe(true);
  });

  it("still refuses cross-origin mutations without a session", () => {
    const req = new Request("http://localhost/api/shopping/", {
      method: "POST",
      headers: { origin: "capacitor://localhost" },
    });
    expect(allowSessionMutation(req, null)).toBe(false);
  });

  it("keeps the person's name through a test session", async () => {
    const session = await issueTestSession("admin@example.com");
    const header = testSessionCookie({ ...session!, name: "Melvin Parinas" }).split(";")[0] ?? "";
    const resolved = await requestSession(new Request("http://localhost/", { headers: { cookie: header, origin: "http://localhost" } }));
    expect(resolved?.name).toBe("Melvin Parinas");
    expect(resolved?.email).toBe("admin@example.com");
  });
});

describe("clerkDisplayName", () => {
  it("prefers the full name, then first and last, then username, never the email", () => {
    expect(clerkDisplayName({ fullName: "Melvin Parinas", firstName: "M" })).toBe("Melvin Parinas");
    expect(clerkDisplayName({ fullName: null, firstName: "Melvin", lastName: " " })).toBe("Melvin");
    expect(clerkDisplayName({ firstName: null, lastName: null, username: "melvin" })).toBe("Melvin");
    expect(clerkDisplayName({ fullName: "melvin parinas" })).toBe("Melvin Parinas");
    expect(clerkDisplayName({ firstName: "anne-marie", lastName: "o'brien" })).toBe("Anne-Marie O'Brien");
    expect(clerkDisplayName({ fullName: "Ronan McDonald" })).toBe("Ronan McDonald");
    expect(clerkDisplayName({ fullName: "  ", firstName: null, lastName: null, username: null })).toBeUndefined();
    expect(clerkDisplayName(null)).toBeUndefined();
  });
});
