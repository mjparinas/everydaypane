import { describe, expect, it } from "vitest";

import { allowSessionMutation, sameOrigin } from "./http";

describe("mutation policy", () => {
  it("allows same-origin browser posts", () => {
    const req = new Request("http://localhost/api/shopping/", {
      method: "POST",
      headers: { origin: "http://localhost" },
    });
    expect(sameOrigin(req)).toBe(true);
    expect(allowSessionMutation(req, null)).toBe(true);
  });

  it("allows Capacitor origins only with a session", () => {
    const req = new Request("https://www.everydaypane.com/api/shopping/", {
      method: "POST",
      headers: { origin: "capacitor://localhost" },
    });
    expect(sameOrigin(req)).toBe(false);
    expect(allowSessionMutation(req, null)).toBe(false);
    expect(allowSessionMutation(req, { email: "a@example.com" })).toBe(true);
  });

  it("allows Bearer clients with a session, but not arbitrary cross-site cookie posts", () => {
    const bearer = new Request("https://www.everydaypane.com/api/shopping/", {
      method: "POST",
      headers: { origin: "https://evil.example", authorization: "Bearer tok" },
    });
    expect(allowSessionMutation(bearer, { email: "a@example.com" })).toBe(true);
    const cookieOnly = new Request("https://www.everydaypane.com/api/shopping/", {
      method: "POST",
      headers: { origin: "https://evil.example" },
    });
    expect(allowSessionMutation(cookieOnly, { email: "a@example.com" })).toBe(false);
  });

  it("does not treat capacitor://localhost as same-origin with http://localhost", () => {
    const req = new Request("http://localhost/api/shopping/", {
      headers: { origin: "capacitor://localhost" },
    });
    expect(sameOrigin(req)).toBe(false);
  });

  it("allows same-host posts that omit Origin when Referer matches (old WebViews)", () => {
    const req = new Request("https://www.everydaypane.com/api/auth/device/start/", {
      method: "POST",
      headers: { referer: "https://www.everydaypane.com/display/unlock/" },
    });
    expect(sameOrigin(req)).toBe(true);
  });

  it("rejects posts with neither Origin, Sec-Fetch-Site, nor a matching Referer", () => {
    const req = new Request("https://www.everydaypane.com/api/auth/device/start/", { method: "POST" });
    expect(sameOrigin(req)).toBe(false);
  });
});
