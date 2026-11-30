import { describe, expect, it } from "vitest";

import { captureOAuthPopup, NATIVE_SSO_CALLBACK, ssoCallbackPath } from "./nativeAuth";

describe("nativeAuth", () => {
  it("names the deep-link Clerk should allowlist", () => {
    expect(NATIVE_SSO_CALLBACK).toBe("everydaypane://sso-callback");
  });

  it("turns a deep-link callback into the WebView SSO path", () => {
    expect(ssoCallbackPath("everydaypane://sso-callback?__clerk_status=complete&rotating_token_nonce=abc")).toBe(
      "/signin/sso-callback?__clerk_status=complete&rotating_token_nonce=abc",
    );
  });

  it("captures Clerk's popup.location.href assignment", () => {
    const seen: string[] = [];
    const popup = captureOAuthPopup((url) => seen.push(url));
    popup.location.href = "https://accounts.google.com/o/oauth2/v2/auth?x=1";
    expect(seen).toEqual(["https://accounts.google.com/o/oauth2/v2/auth?x=1"]);
    popup.close();
    expect(popup.closed).toBe(true);
  });
});
