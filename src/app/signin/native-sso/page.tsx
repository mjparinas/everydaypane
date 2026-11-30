"use client";

import { useEffect } from "react";

import { NATIVE_SSO_CALLBACK } from "@/lib/nativeAuth";

/**
 * HTTPS landing after Google OAuth in Custom Tabs. Clerk redirects here (allowlist this path under
 * Native applications › SSO redirect), then we bounce into `clerk://…` so the Cap shell receives the
 * rotating token nonce. Custom Tabs often fail to hand a custom-scheme redirect straight to the app.
 */
export default function NativeSsoBridgePage() {
  useEffect(() => {
    const q = window.location.search + window.location.hash;
    window.location.replace(`${NATIVE_SSO_CALLBACK}${q}`);
  }, []);

  return (
    <main className="mx-auto flex min-h-[40vh] max-w-md flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <p className="text-sm text-soft">Returning to Everydaypane…</p>
    </main>
  );
}
