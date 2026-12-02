import { describe, expect, it } from "vitest";

import {
  androidIntentCallbackUrl,
  isNativeCallbackUrl,
  NATIVE_SSO_CALLBACK,
  NATIVE_SSO_FINISH,
  NATIVE_SSO_HANDOFF,
  NATIVE_SSO_HTTPS_BRIDGE,
  nativeHandoffCallbackUrl,
  ssoCallbackPath,
} from "./nativeAuth";

describe("nativeAuth", () => {
  it("uses Clerk's default native callback URL", () => {
    expect(NATIVE_SSO_CALLBACK).toBe("clerk://com.everydaypane.app.callback");
  });

  it("names the handoff, HTTPS bridge, and WebView finish URLs", () => {
    expect(NATIVE_SSO_HANDOFF).toMatch(/\/signin\/native-handoff\/$/);
    expect(NATIVE_SSO_HTTPS_BRIDGE).toMatch(/\/signin\/native-sso\/$/);
    expect(NATIVE_SSO_FINISH).toMatch(/\/signin\/sso-callback\/$/);
  });

  it("builds an Android intent:// callback URI targeting com.everydaypane.app", () => {
    expect(androidIntentCallbackUrl("ticket=tok_1")).toBe(
      "intent://sso-callback?ticket=tok_1#Intent;scheme=everydaypane;package=com.everydaypane.app;end",
    );
  });

  it("chooses direct native redirects for the authenticated browser handoff", () => {
    const intentUrl = androidIntentCallbackUrl("ticket=tok_1");
    const schemeUrl = "everydaypane://sso-callback?ticket=tok_1";

    expect(nativeHandoffCallbackUrl("android", intentUrl, schemeUrl)).toBe(intentUrl);
    expect(nativeHandoffCallbackUrl("ios", intentUrl, schemeUrl)).toBe(schemeUrl);
    expect(nativeHandoffCallbackUrl(undefined, intentUrl, schemeUrl)).toBeNull();
  });

  it("accepts clerk and everydaypane callback URLs", () => {
    expect(isNativeCallbackUrl("clerk://com.everydaypane.app.callback?x=1")).toBe(true);
    expect(isNativeCallbackUrl("everydaypane://sso-callback?x=1")).toBe(true);
    expect(isNativeCallbackUrl("https://example.com")).toBe(false);
  });

  it("turns a deep-link callback into the WebView SSO path", () => {
    expect(ssoCallbackPath("everydaypane://sso-callback?ticket=tok_1")).toBe("/signin/sso-callback?ticket=tok_1");
    expect(ssoCallbackPath("clerk://com.everydaypane.app.callback?__clerk_status=complete&rotating_token_nonce=abc")).toBe(
      "/signin/sso-callback?__clerk_status=complete&rotating_token_nonce=abc",
    );
  });
});
