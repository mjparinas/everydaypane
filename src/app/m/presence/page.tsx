import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { PresenceRemote } from "@/components/mobile/PresenceRemote";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobilePresencePage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/presence/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Presence</h1>
      <p className="text-sm text-zinc-600">Share where you are so the wall can show Home, School, or the nearest street.</p>
      <PresenceRemote isAdmin={session.role === "admin"} />
    </div>
  );
}
