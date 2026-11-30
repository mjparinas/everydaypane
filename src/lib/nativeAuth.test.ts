import { describe, expect, it } from "vitest";

import { callbackSearch, isNativeCallbackUrl, NATIVE_SSO_CALLBACK, NATIVE_SSO_HTTPS_BRIDGE, ssoCallbackPath } from "./nativeAuth";

describe("nativeAuth", () => {
  it("uses Clerk's default native callback URL", () => {
    expect(NATIVE_SSO_CALLBACK).toBe("clerk://com.everydaypane.app.callback");
  });

  it("names the HTTPS bridge Custom Tabs should return through", () => {
    expect(NATIVE_SSO_HTTPS_BRIDGE).toMatch(/\/signin\/native-sso\/$/);
  });

  it("accepts clerk and everydaypane callback URLs", () => {
    expect(isNativeCallbackUrl("clerk://com.everydaypane.app.callback?x=1")).toBe(true);
    expect(isNativeCallbackUrl("everydaypane://sso-callback?x=1")).toBe(true);
    expect(isNativeCallbackUrl("https://example.com")).toBe(false);
  });

  it("turns a deep-link callback into the WebView SSO path", () => {
    expect(ssoCallbackPath("clerk://com.everydaypane.app.callback?__clerk_status=complete&rotating_token_nonce=abc")).toBe(
      "/signin/sso-callback?__clerk_status=complete&rotating_token_nonce=abc",
    );
    expect(callbackSearch("everydaypane://sso-callback?rotating_token_nonce=abc")).toBe("?rotating_token_nonce=abc");
  });
});
