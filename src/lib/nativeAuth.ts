import { inNativeApp, nativePlugin } from "./nativeApp";

/** Deep-link scheme already registered on iOS (`Info.plist`) and Android (intent filter). */
export const NATIVE_AUTH_SCHEME = "everydaypane";

/** Clerk Native SSO allowlist entry (Dashboard › Native applications). */
export const NATIVE_SSO_CALLBACK = `${NATIVE_AUTH_SCHEME}://sso-callback`;

/**
 * Starts Google (or other OAuth) without navigating the Cap WebView.
 * Clerk's `signIn.sso({ popup })` rewrites redirects to a postMessage popup-callback, which Custom Tabs
 * cannot complete — so we `create` the attempt, open `externalVerificationRedirectURL` in the system
 * browser, then finish on `/signin/sso-callback/` (Melvin, 2026-11-30).
 */
export async function openNativeAuthSession(url: string): Promise<string | null> {
  if (!inNativeApp()) return null;
  const plugin = nativePlugin();
  if (!plugin?.openAuthSession) return null;
  try {
    const result = await plugin.openAuthSession({ url, callbackScheme: NATIVE_AUTH_SCHEME });
    return typeof result.callbackUrl === "string" && result.callbackUrl.startsWith(`${NATIVE_AUTH_SCHEME}:`) ? result.callbackUrl : null;
  } catch {
    return null;
  }
}

/** Path + query Clerk's HandleSSOCallback expects, from an `everydaypane://sso-callback?...` URL. */
export function ssoCallbackPath(callbackUrl: string): string {
  try {
    const u = new URL(callbackUrl);
    return `/signin/sso-callback/${u.search}${u.hash}`.replace("/?", "?");
  } catch {
    return "/signin/sso-callback/";
  }
}
