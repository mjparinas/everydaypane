import { describe, expect, it } from "vitest";

import { NATIVE_SSO_CALLBACK, ssoCallbackPath } from "./nativeAuth";

describe("nativeAuth", () => {
  it("names the deep-link Clerk should allowlist", () => {
    expect(NATIVE_SSO_CALLBACK).toBe("everydaypane://sso-callback");
  });

  it("turns a deep-link callback into the WebView SSO path", () => {
    expect(ssoCallbackPath("everydaypane://sso-callback?__clerk_status=complete&rotating_token_nonce=abc")).toBe(
      "/signin/sso-callback?__clerk_status=complete&rotating_token_nonce=abc",
    );
  });
});
