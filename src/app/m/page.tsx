import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";
import { loadConfig } from "@/server/config";
import { listPresenceMembers } from "@/server/mobilePresence";
import { listSharedTimers } from "@/server/sharedTimers";
import { listShopping } from "@/server/shopping";

export default async function MobileHomePage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/");
  const accountId = session.accountId;
  const [{ config }, shopping, timers, members] = await Promise.all([
    loadConfig(accountId),
    listShopping(accountId),
    listSharedTimers(accountId),
    listPresenceMembers(accountId),
  ]);
  const open = shopping.items.filter((i) => !i.done).length;
  const homeCount = members.filter((m) => m.home).length;

  return (
    <div className="grid gap-4">
      <section className="rounded-2xl bg-white p-4 shadow-sm">
        <h1 className="text-lg font-bold">{config.name}</h1>
        <p className="mt-1 text-sm text-zinc-600">Remote for your kitchen wall. Signed in as {session.email}.</p>
      </section>
      <section className="grid grid-cols-2 gap-3">
        <Link href="/m/shopping/" className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-2xl font-bold">{open}</p>
          <p className="text-xs font-semibold text-zinc-500">Open shopping</p>
        </Link>
        <Link href="/m/timers/" className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-2xl font-bold">{timers.length}</p>
          <p className="text-xs font-semibold text-zinc-500">Kitchen timers</p>
        </Link>
        <Link href="/m/presence/" className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-2xl font-bold">{homeCount}</p>
          <p className="text-xs font-semibold text-zinc-500">Home now</p>
        </Link>
        <Link href="/m/meals/" className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-2xl font-bold">Meals</p>
          <p className="text-xs font-semibold text-zinc-500">This week&apos;s plan</p>
        </Link>
      </section>
      {members.length > 0 && (
        <section className="rounded-2xl bg-white p-4 shadow-sm">
          <h2 className="text-sm font-bold">Who&apos;s where</h2>
          <ul className="mt-2 grid gap-1 text-sm">
            {members.map((m) => (
              <li key={m.memberKey} className="flex justify-between gap-2">
                <span className="font-medium">{m.displayName}</span>
                <span className="truncate text-zinc-500">{m.placeLabel}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="text-center text-xs text-zinc-500">
        <Link className="underline" href="/family/">
          Classic family page
        </Link>
        {session.role === "admin" ? (
          <>
            {" · "}
            <Link className="underline" href="/household/">
              Household on web
            </Link>
          </>
        ) : null}
      </p>
    </div>
  );
}
