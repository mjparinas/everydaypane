import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CompanionSettings } from "@/components/mobile/CompanionSettings";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

const LINKS = [
  { href: "/m/messages/", label: "Message board" },
  { href: "/m/chores/", label: "Kids chores" },
  { href: "/m/events/", label: "Family events" },
  { href: "/m/tasks/", label: "Tasks" },
  { href: "/m/whiteboard/", label: "Whiteboard" },
  { href: "/m/presence/", label: "Presence / location" },
  { href: "/m/unlock/", label: "Unlock a wall display" },
  { href: "/m/displays/", label: "Displays" },
] as const;

export default async function MobileMorePage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/more/");
  return (
    <div className="grid gap-4">
      <h1 className="text-lg font-bold">More</h1>
      <ul className="grid gap-2">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="block rounded-xl bg-white px-4 py-3 text-sm font-semibold shadow-sm">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
      <CompanionSettings />
      {session.role === "admin" ? (
        <p className="text-sm">
          <a className="font-semibold text-brand underline" href="/household/" target="_blank" rel="noreferrer">
            Open Household on the web
          </a>{" "}
          for views, themes and integrations.
        </p>
      ) : null}
    </div>
  );
}
