"use client";

import { HandleSSOCallback } from "@clerk/nextjs";
import { useRouter } from "next/navigation";

import { NEXT_KEY, safeNext } from "../SignInForm";

// Finishes Google (and other OAuth) after the Cap system browser returns to everydaypane://sso-callback and the
// WebView loads this path with the same query (Melvin, 2026-11-30).

function dest(): string {
  if (typeof window === "undefined") return "/app/";
  return safeNext(sessionStorage.getItem(NEXT_KEY)) ?? safeNext(new URLSearchParams(window.location.search).get("next")) ?? "/app/";
}

export default function SsoCallbackPage() {
  const router = useRouter();

  return (
    <main className="mx-auto flex min-h-[40vh] max-w-md flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <p className="text-sm text-soft">Finishing sign-in…</p>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const next = dest();
          sessionStorage.removeItem(NEXT_KEY);
          const url = decorateUrl(next);
          if (url.startsWith("http")) window.location.href = url;
          else router.replace(url);
        }}
        navigateToSignIn={() => router.replace("/signin/")}
        navigateToSignUp={() => router.replace("/signin/?intent=signup")}
      />
    </main>
  );
}
