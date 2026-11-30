import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { MessageBoard } from "@/components/MessageBoard";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileMessagesPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/messages/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Message board</h1>
      <MessageBoard />
    </div>
  );
}
