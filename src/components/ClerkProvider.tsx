"use client";

import { ClerkProvider as ClerkRoot } from "@clerk/nextjs";
import { useMemo, useSyncExternalStore, type ReactNode } from "react";

import { inNativeApp } from "@/lib/nativeApp";
import { NATIVE_SSO_HTTPS_BRIDGE, openNativeAuthSession } from "@/lib/nativeAuth";
import { SITE_URL } from "@/lib/site";

const subscribeNoop = () => () => undefined;

/** Wraps the app when Clerk publishable key is present; otherwise a no-op for AUTH_TEST_MODE builds. */
export function AppClerkProvider({ children, nonce }: { children: ReactNode; nonce?: string }) {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  // Cap vs browser: server snapshot is false; client reads the EverydaypaneApp UA after hydrate.
  const native = useSyncExternalStore(
    subscribeNoop,
    () => inNativeApp(),
    () => false,
  );

  const oauthTransport = useMemo(
    () =>
      native
        ? {
            getRedirectUrl: () => NATIVE_SSO_HTTPS_BRIDGE,
            open: async (url: URL) => {
              const callbackUrl = await openNativeAuthSession(url.toString(), "clerk");
              if (!callbackUrl) throw new Error("cancelled");
              return { callbackUrl };
            },
          }
        : undefined,
    [native],
  );

  if (!key?.startsWith("pk_")) return <>{children}</>;
  // Cap must stay on /signin/ (system-browser Google). Account Portal Google runs in the WebView and fails.
  const signInUrl = native ? "/signin" : process.env.NEXT_PUBLIC_CLERK_SIGN_IN_URL?.trim() || "/signin";
  const signUpUrl = native ? "/signin" : process.env.NEXT_PUBLIC_CLERK_SIGN_UP_URL?.trim() || "/signin";
  // A relative fallback on the Account Portal host would stay on accounts.everydaypane.com.
  const after = signInUrl.startsWith("http") ? `${SITE_URL}/household/` : "/household/";
  return (
    <ClerkRoot
      // Host allowlists in script-src are ignored when 'strict-dynamic' is set; clerk.browser.js only
      // loads if this nonce matches the CSP from proxy.ts. `dynamic` is required for Clerk to apply it.
      nonce={nonce}
      dynamic
      signInUrl={signInUrl}
      signUpUrl={signUpUrl}
      signInFallbackRedirectUrl={after}
      signUpFallbackRedirectUrl={after}
      // Cap / Electron-style OAuth: open the provider outside the WebView (Clerk internal transport).
      {...(oauthTransport ? { __internal_oauthTransport: oauthTransport } : {})}
      appearance={{
        variables: {
          colorPrimary: "#3b5bdb",
          borderRadius: "0.75rem",
          fontFamily: "Manrope Variable, Manrope, system-ui, sans-serif",
        },
      }}
    >
      {children}
    </ClerkRoot>
  );
}
