"use client";

import { useEffect } from "react";

import { appPathForTab, tabFromHash } from "@/lib/appTabs";
import { signInHref } from "@/lib/site";

// Fragments never reach the server page, so an unsigned visit to /app/#shopping would otherwise
// redirect to sign-in with bare /app/ and land on Notes after. Read the hash in the browser first.

export function AppSignInRedirect() {
  useEffect(() => {
    window.location.replace(signInHref(appPathForTab(tabFromHash(window.location.hash))));
  }, []);

  return (
    <div className="grid min-h-dvh place-items-center bg-bg p-6 text-sm text-soft" role="status">
      Taking you to sign-in…
    </div>
  );
}
