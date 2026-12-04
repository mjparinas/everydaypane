"use client";

import { useClerk } from "@clerk/nextjs";
import { useState } from "react";

import { signOutThisPhone } from "@/components/NativeApp";
import { notifyWallSignOut } from "@/lib/display/wallSignOut";
import { forgetShoppingCaches } from "@/lib/shoppingOffline";
import { signInHref } from "@/lib/site";

async function signOutServer() {
  forgetShoppingCaches(typeof localStorage !== "undefined" ? localStorage : null);
  try {
    await fetch("/api/auth/signout/", { method: "POST" });
  } catch {
    // Best-effort server revoke and cookie clear.
  }
  notifyWallSignOut();
}

export function SignOut() {
  const clerkReady = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_"));
  return clerkReady ? <ClerkSignOut /> : <TestSignOut />;
}

function TestSignOut() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void signOutThisPhone()
          .then(signOutServer)
          .finally(() => window.location.replace("/signin/"));
      }}
    >
      {busy ? "Signing Out…" : "Sign Out"}
    </button>
  );
}

function ClerkSignOut() {
  const { signOut } = useClerk();
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    if (busy) return;
    setBusy(true);
    await signOutThisPhone();
    // End the Clerk client session FIRST so Clerk clears __client on clerk.everydaypane.com
    // and __session / __client_uat on www.everydaypane.com before server-side revocation.
    try {
      await signOut();
    } catch {
      // Fall through to server-side cookie clear + full reload.
    }
    await signOutServer();
    window.location.replace(signInHref());
  }

  return (
    <button type="button" className="btn-ghost" disabled={busy} onClick={() => void handleSignOut()}>
      {busy ? "Signing Out…" : "Sign Out"}
    </button>
  );
}
