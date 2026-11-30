import { inNativeApp, nativePlugin } from "./nativeApp";

/** Deep-link scheme already registered on iOS (`Info.plist`) and Android (intent filter). */
export const NATIVE_AUTH_SCHEME = "everydaypane";

/** Clerk Native SSO allowlist entry (Dashboard › Native applications). */
export const NATIVE_SSO_CALLBACK = `${NATIVE_AUTH_SCHEME}://sso-callback`;

/**
 * A stand-in Window Clerk's `signIn.sso({ popup })` navigates instead of the Cap WebView.
 * When Clerk assigns `popup.location.href`, we open that URL in ASWebAuthenticationSession / Custom Tabs.
 */
export function captureOAuthPopup(onNavigate: (url: string) => void): Window {
  const state = { closed: false, href: "about:blank" };
  const location = {
    get href() {
      return state.href;
    },
    set href(value: string) {
      state.href = value;
      if (value && value !== "about:blank") onNavigate(value);
    },
    assign(value: string) {
      location.href = value;
    },
    replace(value: string) {
      location.href = value;
    },
  };
  return {
    get closed() {
      return state.closed;
    },
    close() {
      state.closed = true;
    },
    location,
    focus() {},
    blur() {},
  } as unknown as Window;
}

/** Opens the system auth browser and returns the deep-link callback URL, or null when cancelled / unavailable. */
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
