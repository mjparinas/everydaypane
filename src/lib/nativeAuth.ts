import { inNativeApp, nativePlugin } from "./nativeApp";
import { SITE_URL } from "./site";

/** Deep-link scheme for Everydaypane (Info.plist + Android intent). */
export const NATIVE_AUTH_SCHEME = "everydaypane";

/**
 * Clerk's default native callback for this Android/iOS app (already on the Native SSO allowlist as
 * `clerk://com.everydaypane.app.callback`). Prefer this over a custom scheme so the rotating token nonce is issued.
 */
export const NATIVE_SSO_CALLBACK = "clerk://com.everydaypane.app.callback";

/** HTTPS bridge Custom Tabs can load, then bounce into the app scheme (also allowlist this in Clerk Native SSO). */
export const NATIVE_SSO_HTTPS_BRIDGE = `${SITE_URL}/signin/native-sso/`;

const CALLBACK_SCHEMES = ["clerk", NATIVE_AUTH_SCHEME] as const;

export function isNativeCallbackUrl(url: string): boolean {
  return CALLBACK_SCHEMES.some((scheme) => url.startsWith(`${scheme}:`));
}

/**
 * Opens the OAuth provider in ASWebAuthenticationSession / Chrome Custom Tabs and returns the deep-link
 * callback URL. Does not navigate the Cap WebView (Melvin, 2026-11-30).
 */
export async function openNativeAuthSession(url: string, callbackScheme = "clerk"): Promise<string | null> {
  if (!inNativeApp()) return null;
  const plugin = nativePlugin();
  if (!plugin?.openAuthSession) return null;
  try {
    const result = await plugin.openAuthSession({ url, callbackScheme });
    return typeof result.callbackUrl === "string" && isNativeCallbackUrl(result.callbackUrl) ? result.callbackUrl : null;
  } catch {
    return null;
  }
}

/** Query string from a native callback URL (`clerk://…` or `everydaypane://…`). */
export function callbackSearch(callbackUrl: string): string {
  try {
    return new URL(callbackUrl).search;
  } catch {
    return "";
  }
}

/** Path Clerk's HandleSSOCallback page expects (fallback when reload isn't available). */
export function ssoCallbackPath(callbackUrl: string): string {
  return `/signin/sso-callback/${callbackSearch(callbackUrl)}`.replace("/?", "?") || "/signin/sso-callback/";
}
