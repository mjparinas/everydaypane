import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { WhiteboardRemote } from "@/components/mobile/WhiteboardRemote";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileWhiteboardPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/whiteboard/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Whiteboard</h1>
      <p className="text-sm text-zinc-600">Same doodle as the kitchen wall.</p>
      <WhiteboardRemote />
    </div>
  );
}
