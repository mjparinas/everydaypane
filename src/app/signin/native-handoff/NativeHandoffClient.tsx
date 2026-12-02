"use client";

import { useEffect, useState } from "react";

export function NativeHandoffClient({
  intentUrl,
  schemeUrl,
  accountLabel,
}: {
  intentUrl: string;
  schemeUrl: string;
  accountLabel?: string | null;
}) {
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    window.location.replace(intentUrl);
  }, [intentUrl]);

  async function switchAccount() {
    if (switching) return;
    setSwitching(true);
    const clerk = (window as unknown as { Clerk?: { signOut?: () => Promise<void> } }).Clerk;
    try {
      await clerk?.signOut?.();
    } catch {
      // Fall through to server cookie clear.
    }
    try {
      await fetch("/api/auth/signout/", { method: "POST" });
    } catch {
      // Best-effort clear.
    }
    window.location.replace("/signin/native-handoff/");
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#19191d] text-white">
      <main className="mx-auto flex flex-1 max-w-[400px] flex-col items-center justify-center gap-4 px-6 py-16 text-center">
        <h1 className="text-[22px] font-bold tracking-tight text-white">You&apos;re signed in</h1>
        <p className="text-sm text-[#a1a1aa]">
          {accountLabel ? `Signed in as ${accountLabel}. ` : ""}
          Tap below if Everydaypane didn&apos;t open automatically.
        </p>
        <a
          href={intentUrl}
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-b from-[#7b4dff] to-[#6838f5] px-4 text-sm font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition hover:brightness-110"
        >
          <span>Continue to Everydaypane</span>
          <svg viewBox="0 0 12 12" className="size-2.5" fill="currentColor" aria-hidden>
            <path d="M3 2l6 4-6 4V2z" />
          </svg>
        </a>
        <div className="flex items-center gap-4 pt-1 text-xs">
          <a href={schemeUrl} className="font-medium text-[#7c5cff] hover:underline">
            Open app link
          </a>
          <span className="text-[#3f3f46]">·</span>
          <button
            type="button"
            disabled={switching}
            onClick={() => void switchAccount()}
            className="font-medium text-[#a1a1aa] hover:text-white disabled:opacity-60"
          >
            {switching ? "Switching…" : "Use a different account"}
          </button>
        </div>
      </main>
    </div>
  );
}
