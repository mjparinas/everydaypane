"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/m/", label: "Home" },
  { href: "/m/shopping/", label: "Shop" },
  { href: "/m/meals/", label: "Meals" },
  { href: "/m/timers/", label: "Timers" },
  { href: "/m/more/", label: "More" },
] as const;

export function MobileNav() {
  const path = usePathname() || "/m/";
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      aria-label="Companion"
    >
      <ul className="mx-auto flex max-w-lg justify-between px-2 pt-1">
        {LINKS.map((l) => {
          const active = l.href === "/m/" ? path === "/m" || path === "/m/" : path.startsWith(l.href);
          return (
            <li key={l.href} className="flex-1">
              <Link
                href={l.href}
                className={`flex flex-col items-center gap-0.5 px-1 py-2 text-[11px] font-semibold ${active ? "text-brand" : "text-zinc-500"}`}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
