import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";
import { listDevices } from "@/server/devices";

export default async function MobileDisplaysPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/displays/");
  const devices = await listDevices(session.accountId);
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Displays</h1>
      <p className="text-sm text-zinc-600">Approve a wall from Unlock, or manage layout on the web Household panel.</p>
      <ul className="grid gap-2">
        {devices.map((d) => (
          <li key={d.id} className="rounded-xl bg-white px-4 py-3 shadow-sm">
            <p className="font-semibold">{d.name}</p>
            <p className="text-xs text-zinc-500">{d.viewId ? `View ${d.viewId}` : "Follows the schedule"}</p>
          </li>
        ))}
        {!devices.length ? <li className="text-sm text-zinc-500">No displays yet.</li> : null}
      </ul>
      <Link href="/m/unlock/" className="btn text-center">
        Unlock a wall
      </Link>
      {session.role === "admin" ? (
        <a className="btn-ghost text-center text-sm" href="/household/" target="_blank" rel="noreferrer">
          Edit views on the web
        </a>
      ) : null}
    </div>
  );
}
