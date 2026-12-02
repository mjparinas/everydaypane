import { inNativeApp, nativePlugin } from "./nativeApp";
import { SITE_URL } from "./site";

/** Deep-link scheme for Everydaypane (Info.plist + Android intent). */
export const NATIVE_AUTH_SCHEME = "everydaypane";

/** App deep-link callback registered in AndroidManifest.xml and Info.plist. */
export const NATIVE_APP_CALLBACK = `${NATIVE_AUTH_SCHEME}://sso-callback`;

/**
 * Clerk's default native callback for this Android/iOS app (already on the Native SSO allowlist as
 * `clerk://com.everydaypane.app.callback`).
 */
export const NATIVE_SSO_CALLBACK = "clerk://com.everydaypane.app.callback";

/**
 * Server-side browser handoff: signs the user in via Clerk's web flow in Custom Tabs / Safari,
 * mints a short-lived single-use Clerk sign-in ticket, and hands it back to the app via deep link.
 */
export const NATIVE_SSO_HANDOFF = `${SITE_URL}/signin/native-handoff/`;

/** HTTPS bridge Custom Tabs / Chrome can load, then bounce into the app scheme. */
export const NATIVE_SSO_HTTPS_BRIDGE = `${SITE_URL}/signin/native-sso/`;

/** WebView page that finishes sign-in after the system browser returns. */
export const NATIVE_SSO_FINISH = `${SITE_URL}/signin/sso-callback/`;

const CALLBACK_SCHEMES = ["clerk", NATIVE_AUTH_SCHEME] as const;

export function isNativeCallbackUrl(url: string): boolean {
  return CALLBACK_SCHEMES.some((scheme) => url.startsWith(`${scheme}:`));
}

/** Android Chrome `intent://` URI targeting com.everydaypane.app so tapping the return button always opens the app. */
export function androidIntentCallbackUrl(query: string): string {
  const clean = query.startsWith("?") ? query.slice(1) : query;
  const suffix = clean ? `?${clean}` : "";
  return `intent://sso-callback${suffix}#Intent;scheme=${NATIVE_AUTH_SCHEME};package=com.everydaypane.app;end`;
}

export function nativeHandoffCallbackUrl(platform: "ios" | "android" | undefined, intentUrl: string, schemeUrl: string): string | null {
  if (platform === "ios" || platform === "android") return platform === "ios" ? schemeUrl : intentUrl;
  return null;
}

/**
 * Opens the OAuth provider in the system browser. On Android the call resolves once Chrome opens; the
 * deep-link return loads {@link NATIVE_SSO_FINISH} in the WebView (so a lost JS promise cannot break
 * sign-in). On iOS ASWebAuthenticationSession also loads that finish URL when the session ends.
 */
export async function openNativeAuthSession(url: string, callbackScheme = "clerk"): Promise<boolean> {
  if (!inNativeApp()) return false;
  const plugin = nativePlugin();
  if (!plugin?.openAuthSession) {
    throw new Error("This app build can't open the system browser for Google. Install the latest Everydaypane APK.");
  }
  try {
    await plugin.openAuthSession({ url, callbackScheme, finishUrl: NATIVE_SSO_FINISH });
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/cancel/i.test(msg)) return false;
    throw new Error(msg || "Couldn't open the sign-in browser.");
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

/** Path Clerk's HandleSSOCallback page expects. */
export function ssoCallbackPath(callbackUrl: string): string {
  return `/signin/sso-callback/${callbackSearch(callbackUrl)}`.replace("/?", "?") || "/signin/sso-callback/";
}
