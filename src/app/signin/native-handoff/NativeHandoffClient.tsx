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
    <main className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="text-xl font-bold tracking-tight">You&apos;re signed in</h1>
      <p className="text-sm text-soft">
        {accountLabel ? `Signed in as ${accountLabel}. ` : ""}
        Tap below if Everydaypane didn&apos;t open automatically.
      </p>
      <a href={intentUrl} className="btn-primary w-full max-w-xs justify-center">
        Continue to Everydaypane
      </a>
      <a href={schemeUrl} className="text-xs font-semibold text-brand hover:underline">
        Open Everydaypane app link
      </a>
    </main>
  );
}
