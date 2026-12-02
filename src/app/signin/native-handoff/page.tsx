import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { clerkConfigured } from "@/lib/authFlags";
import { androidIntentCallbackUrl, NATIVE_APP_CALLBACK, NATIVE_SSO_HANDOFF, nativeHandoffCallbackUrl } from "@/lib/nativeAuth";
import { authHref } from "@/lib/site";

import { NativeHandoffClient } from "./NativeHandoffClient";

export const metadata: Metadata = { title: "Return to Everydaypane", robots: { index: false, follow: false } };

/**
 * Browser-to-app Clerk sign-in handoff (Android Chrome Custom Tabs & iOS ASWebAuthenticationSession).
 *
 * 1. If the browser isn't signed into Clerk yet, bounce to Clerk's Account Portal (standard web OAuth:
 *    Google, email, passkeys, 2FA — no WebView restrictions, no rotating_token_nonce needed).
 * 2. Once signed in, mint a short-lived single-use Clerk sign-in token on the server and hand it back
 *    to the Capacitor app via `everydaypane://sso-callback?ticket=…`.
 */
export default async function NativeHandoffPage({ searchParams }: { searchParams: Promise<{ platform?: string }> }) {
  if (!clerkConfigured()) redirect("/signin/");

  const sp = await searchParams;
  const ua = (await headers()).get("user-agent") ?? "";
  const isIos = sp.platform === "ios" || /iPhone|iPad|iPod/i.test(ua);

  const { auth, clerkClient, currentUser } = await import("@clerk/nextjs/server");
  const { userId } = await auth();

  if (!userId) {
    const returnBack = sp.platform ? `${NATIVE_SSO_HANDOFF}?platform=${encodeURIComponent(sp.platform)}` : NATIVE_SSO_HANDOFF;
    const portalBase = process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL?.trim();
    if (portalBase && /^https?:\/\//.test(portalBase)) {
      const url = new URL(portalBase);
      url.searchParams.set("redirect_url", returnBack);
      redirect(url.toString());
    }
    redirect(authHref("/signin/", `/signin/native-handoff/${sp.platform ? `?platform=${encodeURIComponent(sp.platform)}` : ""}`));
  }

  const clerk = await clerkClient();
  const signInToken = await clerk.signInTokens.createSignInToken({
    userId,
    expiresInSeconds: 120,
  });

  const query = `ticket=${encodeURIComponent(signInToken.token)}`;
  const schemeUrl = `${NATIVE_APP_CALLBACK}?${query}`;

  // iOS ASWebAuthenticationSession intercepts an HTTP 302 to `everydaypane://…` and closes automatically.
  if (isIos) redirect(schemeUrl);

  const user = await currentUser().catch(() => null);
  const accountLabel = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? null;
  const intentUrl = androidIntentCallbackUrl(query);

  // Use a server redirect for Android rather than a script-initiated intent:// navigation.
  // Chrome Custom Tabs can leave the authenticated user in the browser when JavaScript
  // tries to launch the app without a gesture.
  const callbackUrl = nativeHandoffCallbackUrl(
    sp.platform === "ios" || sp.platform === "android" ? sp.platform : undefined,
    intentUrl,
    schemeUrl,
  );
  if (callbackUrl) redirect(callbackUrl);

  return <NativeHandoffClient intentUrl={intentUrl} schemeUrl={schemeUrl} accountLabel={accountLabel} />;
}
