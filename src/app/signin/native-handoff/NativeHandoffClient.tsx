"use client";

import { useEffect } from "react";

export function NativeHandoffClient({
  intentUrl,
  schemeUrl,
  accountLabel,
}: {
  intentUrl: string;
  schemeUrl: string;
  accountLabel?: string | null;
}) {
  useEffect(() => {
    window.location.replace(intentUrl);
  }, [intentUrl]);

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
        <a href={schemeUrl} className="text-xs font-medium text-[#7c5cff] hover:underline">
          Open Everydaypane app link
        </a>
      </main>
    </div>
  );
}
