import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { RemoteTimers } from "@/components/mobile/RemoteTimers";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileTimersPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/timers/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Kitchen timers</h1>
      <p className="text-sm text-zinc-600">Start a timer on your phone — every wall rings when it&apos;s done.</p>
      <RemoteTimers />
    </div>
  );
}
