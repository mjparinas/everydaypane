"use client";

import { useClerk } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

import { signOutThisPhone } from "@/components/NativeApp";
import { notifyWallSignOut } from "@/lib/display/wallSignOut";
import { signInHref } from "@/lib/site";

async function signOutAccount() {
  const response = await fetch("/api/auth/signout/", { method: "POST" });
  if (!response.ok) throw new Error("Couldn't sign out");
  notifyWallSignOut();
}

export function SignOut() {
  const clerkReady = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_"));
  return clerkReady ? <ClerkSignOut /> : <TestSignOut />;
}

function TestSignOut() {
  const router = useRouter();
  return (
    <button
      className="btn-ghost"
      onClick={() => {
        void signOutThisPhone()
          .then(signOutAccount)
          .then(() => router.replace("/signin/"));
      }}
    >
      Sign Out
    </button>
  );
}

function ClerkSignOut() {
  const router = useRouter();
  const { signOut } = useClerk();
  return (
    <button
      className="btn-ghost"
      onClick={() => {
        void signOutThisPhone()
          .then(signOutAccount)
          .then(() => signOut({ redirectUrl: signInHref() }))
          .catch(() => router.replace(signInHref()));
      }}
    >
      Sign Out
    </button>
  );
}
