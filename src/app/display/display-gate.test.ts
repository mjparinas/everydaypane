import { describe, expect, it } from "vitest";

import { POST as adminSignoutPOST } from "@/app/api/admin/signout/route";
import { POST as deviceSignoutPOST } from "@/app/api/auth/device/signout/route";
import { POST as signoutPOST } from "@/app/api/auth/signout/route";
import { GET as legacyDisplayGET } from "@/app/d/[token]/route";
import { GET as displayGET } from "@/app/display/route";
import { createAccount, LEGACY_ACCOUNT_ID } from "@/server/accounts";
import { addDevice, deviceForToken } from "@/server/devices";
import { DISPLAY_COOKIE, WALL_COOKIE, wallCookieHeader } from "@/server/displayAuth";
import { cookieFor, req, useTestServer } from "@/test/server";

describe("display gate", () => {
  useTestServer();

  it("redirects bare /d/<token>/ to /display/", async () => {
    const { token } = await addDevice(LEGACY_ACCOUNT_ID, "Kitchen", null);
    const r = await legacyDisplayGET(req(`http://localhost/d/${token}/`));
    expect(r.status).toBe(308);
    expect(r.headers.get("Location")).toMatch(/\/display\/$/);
  });

  it("sends locked browsers to /display/unlock/", async () => {
    const r = await displayGET(req("http://localhost/display/"));
    expect(r.status).toBe(307);
    expect(r.headers.get("Location")).toMatch(/\/display\/unlock\/$/);
    expect(r.headers.get("Cache-Control")).toMatch(/no-store/);
  });

  it("serves the dashboard HTML when ep_wall is valid", async () => {
    const { token } = await addDevice(LEGACY_ACCOUNT_ID, "Kitchen", null);
    const cookie = wallCookieHeader(token).split(";")[0]!;
    const r = await displayGET(req("http://localhost/display/", { headers: { cookie } }));
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain(`data-token="${token}"`);
    expect(html).toContain("/display/display.js");
    const setCookies = r.headers.getSetCookie?.() ?? [];
    expect(setCookies.some((c) => c.startsWith(`${WALL_COOKIE}=`))).toBe(true);
  });

  it("soft-locks by clearing both display cookies without rotating the device token", async () => {
    const { token } = await addDevice(LEGACY_ACCOUNT_ID, "Kitchen", null);
    const r = await deviceSignoutPOST(req("/api/auth/device/signout/", { method: "POST", body: "{}" }));
    expect(r.status).toBe(200);
    const setCookies = r.headers.getSetCookie?.() ?? [];
    const joined = setCookies.join("\n");
    expect(joined).toMatch(new RegExp(`${WALL_COOKIE}=;.*Max-Age=0`));
    expect(joined).toMatch(new RegExp(`${DISPLAY_COOKIE}=;.*Max-Age=0`));
    expect(await deviceForToken(token)).toBeTruthy();
  });

  it("clears this browser's wall cookies when signing out without revoking the display", async () => {
    const { token } = await addDevice(LEGACY_ACCOUNT_ID, "Kitchen", null);
    const r = await signoutPOST(req("/api/auth/signout/", { method: "POST" }));
    const cookies = r.headers.getSetCookie().join("\n");
    expect(cookies).toMatch(new RegExp(`${WALL_COOKIE}=;.*Path=/;.*Max-Age=0`));
    expect(cookies).toMatch(new RegExp(`${DISPLAY_COOKIE}=;.*Path=/api/display/;.*Max-Age=0`));
    expect(cookies).toMatch(/ep_test_session=;.*Max-Age=0/);
    expect(await deviceForToken(token)).toBeTruthy();
  });

  it("clears wall cookies when signing out of platform admin", async () => {
    const r = await adminSignoutPOST(req("/api/admin/signout/", { method: "POST" }));
    const cookies = r.headers.getSetCookie().join("\n");
    expect(cookies).toMatch(new RegExp(`${WALL_COOKIE}=;.*Max-Age=0`));
    expect(cookies).toMatch(new RegExp(`${DISPLAY_COOKIE}=;.*Max-Age=0`));
  });

  it("locks a leftover wall from another signed-in household", async () => {
    const other = await createAccount("Other home", "other@example.com");
    const { token } = await addDevice(other.id, "Kitchen", null);
    const wall = wallCookieHeader(token).split(";")[0]!;
    const admin = await cookieFor("admin@example.com");
    const r = await displayGET(req("/display/", { headers: { cookie: `${admin}; ${wall}` } }));
    expect(r.status).toBe(307);
    expect(r.headers.get("Location")).toMatch(/\/display\/unlock\/$/);
    const cookies = r.headers.getSetCookie().join("\n");
    expect(cookies).toMatch(new RegExp(`${WALL_COOKIE}=;.*Max-Age=0`));
    expect(cookies).toMatch(new RegExp(`${DISPLAY_COOKIE}=;.*Max-Age=0`));
    expect(await deviceForToken(token)).toBeTruthy();
  });

  it("keeps a wall unlocked for a member of its household", async () => {
    const { token } = await addDevice(LEGACY_ACCOUNT_ID, "Kitchen", null);
    const wall = wallCookieHeader(token).split(";")[0]!;
    const family = await cookieFor("kid@example.com");
    const r = await displayGET(req("/display/", { headers: { cookie: `${family}; ${wall}` } }));
    expect(r.status).toBe(200);
  });
});
