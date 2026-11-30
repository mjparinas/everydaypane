import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { KidsChores } from "@/components/KidsChores";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileChoresPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/chores/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Kids chores</h1>
      <KidsChores />
    </div>
  );
}
