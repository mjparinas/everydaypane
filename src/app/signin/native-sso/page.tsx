"use client";

import { useEffect, useSyncExternalStore } from "react";

import { NATIVE_SSO_CALLBACK } from "@/lib/nativeAuth";

const subscribeNoop = () => () => undefined;

/**
 * Fallback HTTPS bridge for older builds or flows that redirect here after Google OAuth.
 * Android Chrome blocks script-initiated custom-scheme redirects without a user gesture,
 * so we also render a tappable button that opens the app directly.
 */
export default function NativeSsoBridgePage() {
  const target = useSyncExternalStore(
    subscribeNoop,
    () => `${NATIVE_SSO_CALLBACK}${window.location.search}${window.location.hash}`,
    () => NATIVE_SSO_CALLBACK,
  );

  useEffect(() => {
    window.location.replace(target);
  }, [target]);

  return (
    <main className="mx-auto flex min-h-[40vh] max-w-md flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <p className="text-sm text-soft">Returning to Everydaypane…</p>
      <a href={target} className="btn-primary">
        Return to Everydaypane
      </a>
    </main>
  );
}
