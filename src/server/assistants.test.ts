import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET as serverMeta } from "@/app/.well-known/oauth-authorization-server/route";
import { GET as resourceMeta } from "@/app/.well-known/oauth-protected-resource/[[...path]]/route";
import { DELETE as connectionDELETE, GET as connectionsGET } from "@/app/api/assistants/route";
import { GET as mcpGET, POST as mcpPOST } from "@/app/api/mcp/route";
import { POST as approvePOST } from "@/app/api/oauth/approve/route";
import { POST as registerPOST } from "@/app/api/oauth/register/route";
import { POST as revokePOST } from "@/app/api/oauth/revoke/route";
import { POST as tokenPOST } from "@/app/api/oauth/token/route";
import { featureFlag } from "@/lib/featureFlags";
import { SITE_URL } from "@/lib/site";
import { cookieFor, req, useTestServer } from "@/test/server";

import { createAccount, LEGACY_ACCOUNT_ID, upsertMember } from "./accounts";
import { findClient, pkceChallenge, redirectAllowed, refreshTokens, sessionForToken } from "./assistantAuth";
import { zonedInstant } from "./assistantTools";
import { run } from "./db";
import { createFamilyEvent, familyEventRoom, listFamilyEvents, MAX_FAMILY_EVENTS } from "./familyEvents";
import { clearFlagCache } from "./featureFlags";
import { mealsBetween } from "./meals";
import { listMessages } from "./messages";
import type * as PublicUrl from "./publicUrl";
import { listShopping } from "./shopping";

vi.mock("./calendars", () => ({
  combinedFeed: vi.fn(async () => ({
    data: {
      updatedAt: 0,
      from: "2026-01-01",
      to: "2028-01-01",
      events: [
        {
          id: "a",
          title: "Swimming",
          start: "2026-12-22T01:00:00Z",
          end: "2026-12-22T02:00:00Z",
          allDay: false,
          color: "#000",
          calendar: "Kids",
        },
      ],
    },
    connected: true,
    stale: false,
  })),
}));
vi.mock("./weather", () => ({
  weather: vi.fn(async () => ({
    value: { units: { temp: "°C", wind: "km/h" }, days: [{ date: "2026-12-21", code: 63, max: 7.4, min: 2, precip: 90 }] },
    stale: false,
  })),
}));
const document = vi.hoisted(() => ({ body: "" }));
vi.mock("./publicUrl", async (original) => ({
  ...(await original<typeof PublicUrl>()),
  fetchPublicHttps: vi.fn(async () => new Response(document.body)),
}));

const REDIRECT = "https://claude.ai/api/mcp/auth_callback";
const VERIFIER = "v".repeat(50);

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  req(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const form = (path: string, fields: Record<string, string>) =>
  req(path, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });

const register = async () =>
  (
    (await (await registerPOST(post("/api/oauth/register/", { client_name: "Claude", redirect_uris: [REDIRECT] }))).json()) as {
      client_id: string;
    }
  ).client_id;

const query = (clientId: string, extra: Record<string, string> = {}) =>
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT,
    response_type: "code",
    code_challenge: pkceChallenge(VERIFIER),
    code_challenge_method: "S256",
    state: "xyz",
    resource: `${SITE_URL}/api/mcp/`,
    ...extra,
  }).toString();

const approve = async (cookie: string, q: string, write = true, allow = true) =>
  approvePOST(post("/api/oauth/approve/", { query: q, allow, write }, { cookie }));

async function connect(email = "admin@example.com", write = true) {
  const clientId = await register();
  const r = await approve(await cookieFor(email), query(clientId), write);
  const back = new URL(((await r.json()) as { redirect: string }).redirect);
  const code = back.searchParams.get("code")!;
  const t = await tokenPOST(
    form("/api/oauth/token/", {
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: REDIRECT,
      code_verifier: VERIFIER,
    }),
  );
  const tokens = (await t.json()) as { access_token: string; refresh_token: string; scope: string };
  return { clientId, code, back, ...tokens };
}

const rpc = (token: string, method: string, params: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  mcpPOST(post("/api/mcp/", { jsonrpc: "2.0", id: 1, method, params }, { authorization: `Bearer ${token}`, ...headers }));

async function call(token: string, name: string, args: Record<string, unknown>) {
  const body = (await (await rpc(token, "tools/call", { name, arguments: args })).json()) as {
    result: { content: { text: string }[]; isError?: boolean };
  };
  const text = body.result.content[0]!.text;
  return { isError: Boolean(body.result.isError), text, data: (body.result.isError ? null : JSON.parse(text)) as never };
}

describe("AI assistants over MCP", () => {
  useTestServer();
  beforeEach(() => {
    clearFlagCache();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T18:00:00Z"));
    return () => vi.useRealTimers();
  });

  it("tells an assistant where to sign in", async () => {
    const r = await mcpPOST(post("/api/mcp/", { jsonrpc: "2.0", id: 1, method: "tools/list" }));
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toContain(`resource_metadata="${SITE_URL}/.well-known/oauth-protected-resource/api/mcp"`);
    expect(await (await resourceMeta()).json()).toMatchObject({ resource: `${SITE_URL}/api/mcp/`, authorization_servers: [SITE_URL] });
    expect(await (await serverMeta()).json()).toMatchObject({
      issuer: SITE_URL,
      code_challenge_methods_supported: ["S256"],
      client_id_metadata_document_supported: true,
      token_endpoint_auth_methods_supported: ["none"],
    });
    expect((await mcpGET()).status).toBe(405);
  });

  it("signs in with PKCE, once per code, saying who it is", async () => {
    const c = await connect();
    expect(c.back.searchParams.get("state")).toBe("xyz");
    expect(c.back.searchParams.get("iss")).toBe(SITE_URL);
    expect(c.scope).toBe("family:read family:write");
    const again = await tokenPOST(
      form("/api/oauth/token/", {
        grant_type: "authorization_code",
        code: c.code,
        client_id: c.clientId,
        redirect_uri: REDIRECT,
        code_verifier: VERIFIER,
      }),
    );
    expect(await again.json()).toEqual({ error: "invalid_grant" });
  });

  it("refuses a wrong verifier, an unregistered address and cross-site approval", async () => {
    const clientId = await register();
    const cookie = await cookieFor("admin@example.com");
    const r = await approve(cookie, query(clientId));
    const code = new URL(((await r.json()) as { redirect: string }).redirect).searchParams.get("code")!;
    const bad = await tokenPOST(
      form("/api/oauth/token/", {
        grant_type: "authorization_code",
        code,
        client_id: clientId,
        redirect_uri: REDIRECT,
        code_verifier: "w".repeat(50),
      }),
    );
    expect(bad.status).toBe(400);
    expect((await approve(cookie, query(clientId, { redirect_uri: "https://evil.example/cb" }))).status).toBe(400);
    const crossSite = await approvePOST(
      post("/api/oauth/approve/", { query: query(clientId), allow: true, write: true }, { cookie, origin: "https://evil.example" }),
    );
    expect(crossSite.status).toBe(403);
    const no = (await (await approve(cookie, query(clientId), true, false)).json()) as { redirect: string };
    expect(new URL(no.redirect).searchParams.get("error")).toBe("access_denied");
  });

  it("rotates refresh tokens and ends the connection when an old one comes back", async () => {
    const c = await connect();
    const next = await refreshTokens({ refreshToken: c.refresh_token, clientId: c.clientId });
    expect(next.ok).toBe(true);
    expect(await sessionForToken(c.access_token)).toBeNull();
    // A retry right after is only a lost answer.
    expect((await refreshTokens({ refreshToken: c.refresh_token, clientId: c.clientId })).ok).toBe(false);
    if (!next.ok) return;
    expect(await sessionForToken(next.tokens.access_token)).not.toBeNull();
    vi.setSystemTime(Date.now() + 5 * 60_000);
    expect((await refreshTokens({ refreshToken: c.refresh_token, clientId: c.clientId })).ok).toBe(false);
    expect(await sessionForToken(next.tokens.access_token)).toBeNull();
  });

  it("ends the connection when a token from two rotations ago comes back", async () => {
    const c = await connect();
    const second = await refreshTokens({ refreshToken: c.refresh_token, clientId: c.clientId });
    if (!second.ok) throw new Error("refresh failed");
    const third = await refreshTokens({ refreshToken: second.tokens.refresh_token, clientId: c.clientId });
    if (!third.ok) throw new Error("refresh failed");
    expect((await refreshTokens({ refreshToken: c.refresh_token, clientId: c.clientId })).ok).toBe(false);
    expect(await sessionForToken(third.tokens.access_token)).toBeNull();
  });

  it("never pushes events off a full family calendar", async () => {
    const { access_token: t } = await connect();
    for (let i = 0; i < MAX_FAMILY_EVENTS; i++) {
      await createFamilyEvent(LEGACY_ACCOUNT_ID, {
        title: `Event ${i}`,
        start: "2026-12-28",
        end: "2026-12-29",
        allDay: true,
        createdBy: "admin@example.com",
      });
    }
    const r = await call(t, "add_events", { events: [{ title: "One more", date: "2027-01-05" }] });
    expect(r.data).toMatchObject({ added: [], skipped: [{ title: "One more" }] });
    expect(await familyEventRoom(LEGACY_ACCOUNT_ID)).toBe(0);
  });

  it("stops reading an app document that's too big", async () => {
    const url = "https://app.example.com/oauth/huge.json";
    document.body = JSON.stringify({ client_id: url, redirect_uris: [REDIRECT], padding: "x".repeat(30_000) });
    expect(await findClient(url)).toBeNull();
  });

  it("expires, revokes and stops with the membership", async () => {
    await cookieFor("admin@example.com");
    await upsertMember(LEGACY_ACCOUNT_ID, "sam@example.com", "family");
    const c = await connect("sam@example.com");
    expect(await sessionForToken(c.access_token)).toMatchObject({ email: "sam@example.com", role: "family", person: "Sam" });
    await run("DELETE FROM account_members WHERE email = ?", ["sam@example.com"]);
    expect(await sessionForToken(c.access_token)).toBeNull();
    const mine = await connect();
    await revokePOST(form("/api/oauth/revoke/", { token: mine.refresh_token }));
    expect(await sessionForToken(mine.access_token)).toBeNull();
    const later = await connect();
    vi.setSystemTime(Date.now() + 2 * 3_600_000);
    expect(await sessionForToken(later.access_token)).toBeNull();
  });

  it("speaks the earlier protocol and the 2026-07-28 one", async () => {
    const { access_token: t } = await connect();
    const init = (await (await rpc(t, "initialize", { protocolVersion: "2025-06-18" })).json()) as { result: Record<string, unknown> };
    expect(init.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} } });
    expect(init.result.resultType).toBeUndefined();
    const note = await mcpPOST(
      post("/api/mcp/", { jsonrpc: "2.0", method: "notifications/initialized" }, { authorization: `Bearer ${t}` }),
    );
    expect(note.status).toBe(202);

    const meta = {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {},
    };
    const headers = { "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list" };
    const list = (await (await rpc(t, "tools/list", { _meta: meta }, headers)).json()) as {
      result: { resultType: string; ttlMs: number; cacheScope: string; tools: { name: string; inputSchema: { type: string } }[] };
    };
    expect(list.result).toMatchObject({ resultType: "complete", cacheScope: "private" });
    expect(list.result.tools.map((x) => x.name)).toEqual([
      "get_week",
      "add_events",
      "plan_meals",
      "add_shopping",
      "add_todos",
      "tick_off",
      "post_note",
    ]);
    for (const tool of list.result.tools) expect(tool.inputSchema.type).toBe("object");

    const mismatch = await rpc(t, "tools/list", { _meta: meta }, { ...headers, "mcp-method": "tools/call" });
    expect(mismatch.status).toBe(400);
    expect(await mismatch.json()).toMatchObject({ error: { code: -32020 } });
    const old = await rpc(t, "tools/list", { _meta: { ...meta, "io.modelcontextprotocol/protocolVersion": "1999-01-01" } }, headers);
    expect(await old.json()).toMatchObject({ error: { code: -32022 } });
    const unknown = await rpc(t, "resources/list", { _meta: meta }, { ...headers, "mcp-method": "resources/list" });
    expect(unknown.status).toBe(404);
    expect((await rpc(t, "tools/list", {}, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("reads the week and adds to the family's lists", async () => {
    const { access_token: t } = await connect();

    const added = await call(t, "add_events", {
      events: [
        { title: "Winter concert", date: "2026-12-22", startTime: "18:30" },
        { title: "No school", date: "2026-12-23" },
      ],
    });
    expect(added.data).toMatchObject({ added: [{ title: "Winter concert" }, { title: "No school" }] });
    const events = await listFamilyEvents(LEGACY_ACCOUNT_ID);
    // 6:30 PM in Vancouver is UTC−7 all year.
    expect(events.find((e) => e.title === "Winter concert")).toMatchObject({ start: "2026-12-23T01:30:00.000Z" });
    expect(events.find((e) => e.title === "No school")).toMatchObject({ start: "2026-12-23", end: "2026-12-24", allDay: true });
    const repeat = await call(t, "add_events", { events: [{ title: "No school", date: "2026-12-23" }] });
    expect(repeat.data).toMatchObject({ added: [], skipped: [{ why: "Already on the family calendar" }] });

    await call(t, "plan_meals", { meals: [{ date: "2026-12-22", slot: "dinner", text: "Tacos" }] });
    const kept = await call(t, "plan_meals", {
      meals: [
        { date: "2026-12-22", slot: "dinner", text: "Soup" },
        { date: "2027-06-01", slot: "dinner", text: "Far off" },
      ],
    });
    expect(kept.data).toMatchObject({ planned: [], notChanged: [{ alreadyPlanned: "Tacos" }, { date: "2027-06-01" }] });
    expect((await mealsBetween(LEGACY_ACCOUNT_ID, "2026-12-22", 1))["2026-12-22"]?.dinner).toBe("Tacos");

    await call(t, "add_shopping", { items: [{ name: "Tortillas" }, { name: "Milk", runningLow: true }] });
    const twice = await call(t, "add_shopping", { items: [{ name: "milk" }] });
    expect(twice.data).toMatchObject({ added: [], alreadyThere: ["milk"] });

    const week = await call(t, "get_week", { days: 2 });
    const data = week.data as { today: string; days: Record<string, unknown>[]; shopping: { id: string; name: string }[] };
    expect(data.today).toBe("2026-12-21");
    expect(data.days[0]).toMatchObject({ events: [{ title: "Swimming", time: "18:00–19:00" }], weather: { sky: "Rain", high: "7°C" } });
    expect(data.days[1]).toMatchObject({ meals: { dinner: "Tacos" } });
    expect(data.shopping.map((s) => s.name)).toEqual(["Tortillas", "Milk"]);

    await call(t, "tick_off", { shoppingIds: [data.shopping[0]!.id] });
    expect((await listShopping(LEGACY_ACCOUNT_ID)).items.find((i) => i.text === "Tortillas")?.done).toBe(true);

    await call(t, "post_note", { text: "Concert at 6:30" });
    expect(await listMessages(LEGACY_ACCOUNT_ID)).toMatchObject([{ author: "Admin", text: "Concert at 6:30" }]);

    const todos = await call(t, "add_todos", { titles: ["Pack skates"] });
    expect(todos.text).toContain("No to-do list is connected");
    expect((await call(t, "add_shopping", { items: [] })).isError).toBe(true);
  });

  it("can be connected to read only", async () => {
    const { access_token: t, scope } = await connect("admin@example.com", false);
    expect(scope).toBe("family:read");
    const list = (await (await rpc(t, "tools/list")).json()) as { result: { tools: { name: string }[] } };
    expect(list.result.tools.map((x) => x.name)).toEqual(["get_week"]);
    expect((await call(t, "add_shopping", { items: [{ name: "Milk" }] })).isError).toBe(true);
    expect((await listShopping(LEGACY_ACCOUNT_ID)).items).toEqual([]);
  });

  it("is on Household", async () => {
    const free = await createAccount("Free home", "free@example.com", undefined, { trial: false });
    const clientId = await register();
    expect((await approve(await cookieFor("free@example.com"), query(clientId))).status).toBe(402);

    // A trial that ends leaves the connection, but the tools say it's a Household thing.
    const trial = await createAccount("Trial home", "trial@example.com");
    await upsertMember(trial.id, "trial@example.com", "admin");
    const { access_token: t } = await connect("trial@example.com");
    await run("UPDATE accounts SET trial_ends_at = ? WHERE id = ?", [Date.now() - 1, trial.id]);
    const r = await call(t, "get_week", {});
    expect(r.text).toContain("Household");
    expect(free.id).toBeTruthy();
  });

  it("lists connections and lets people disconnect their own, admins any", async () => {
    const kid = await connect("kid@example.com");
    const admin = await connect();
    const list = async (email: string) =>
      (await (await connectionsGET(req("/api/assistants/", { headers: { cookie: await cookieFor(email) } }))).json()) as {
        connections: { id: string; person: string; mine: boolean }[];
      };
    const all = await list("admin@example.com");
    expect(all.connections).toHaveLength(2);
    const own = await list("kid@example.com");
    expect(own.connections).toMatchObject([{ person: "Kid", mine: true }]);
    const adminsOne = all.connections.find((c) => c.mine)!;
    const cookie = await cookieFor("kid@example.com");
    expect((await connectionDELETE(req(`/api/assistants/?id=${adminsOne.id}`, { method: "DELETE", headers: { cookie } }))).status).toBe(
      404,
    );
    expect(
      (await connectionDELETE(req(`/api/assistants/?id=${own.connections[0]!.id}`, { method: "DELETE", headers: { cookie } }))).status,
    ).toBe(200);
    expect(await sessionForToken(kid.access_token)).toBeNull();
    expect(await sessionForToken(admin.access_token)).not.toBeNull();
  });

  it("goes away when staff switch it off", async () => {
    const { access_token: t } = await connect();
    await run("INSERT INTO feature_flags (name, value, updated_at) VALUES (?, 'false', 0)", [featureFlag("assistants")]);
    clearFlagCache();
    expect((await rpc(t, "tools/list")).status).toBe(404);
    expect((await serverMeta()).status).toBe(404);
  });

  it("takes an app's published document only when it names its own address", async () => {
    const url = "https://app.example.com/oauth/client.json";
    document.body = JSON.stringify({ client_id: "https://other.example.com/x.json", client_name: "Fake", redirect_uris: [REDIRECT] });
    expect(await findClient(url)).toBeNull();
    const local = "https://app.example.com/oauth/cli.json";
    document.body = JSON.stringify({ client_id: local, client_name: "Claude Code", redirect_uris: ["http://localhost/callback"] });
    const client = (await findClient(local))!;
    expect(client.name).toBe("Claude Code");
    // Any port on this computer, but nothing else about the address may change.
    expect(redirectAllowed(client, "http://localhost:3118/callback")).toBe(true);
    expect(redirectAllowed(client, "http://localhost:3118/other")).toBe(false);
    expect(redirectAllowed(client, "http://192.168.1.2/callback")).toBe(false);
    expect(redirectAllowed(client, "javascript:alert(1)")).toBe(false);
  });

  it("reads a wall-clock time in the household's zone", () => {
    expect(zonedInstant("2026-12-22", "08:00", "America/Vancouver")).toBe("2026-12-22T15:00:00.000Z");
    expect(zonedInstant("2026-12-22", "08:00", "America/Toronto")).toBe("2026-12-22T13:00:00.000Z");
    expect(zonedInstant("2026-07-01", "00:15", "America/Toronto")).toBe("2026-07-01T04:15:00.000Z");
  });
});
