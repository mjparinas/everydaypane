import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { FamilyEvents } from "@/components/FamilyEvents";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileEventsPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/events/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Family events</h1>
      <FamilyEvents />
    </div>
  );
}
