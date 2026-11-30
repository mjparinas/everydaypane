import type { Metadata } from "next";

import { CapBridge } from "@/components/mobile/CapBridge";
import { MobileNav } from "@/components/mobile/MobileNav";
import { Mark } from "@/components/Wordmark";

export const metadata: Metadata = {
  title: "Everydaypane",
  robots: { index: false, follow: false },
};

// Capacitor companion shell (Melvin, 2026-11-29): wall is the OS; /m/ is the phone remote.
export default function MobileLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-[#f6f7fb] text-zinc-900">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-zinc-200/80 bg-white/90 px-4 py-3 backdrop-blur">
        <Mark size={28} />
        <div className="min-w-0">
          <p className="text-sm font-extrabold tracking-tight">
            everyday<span className="text-brand">pane</span>
          </p>
          <p className="text-[11px] text-zinc-500">Wall remote</p>
        </div>
      </header>
      <CapBridge>
        <main className="mx-auto max-w-lg px-4 pb-24 pt-4">{children}</main>
      </CapBridge>
      <MobileNav />
    </div>
  );
}
