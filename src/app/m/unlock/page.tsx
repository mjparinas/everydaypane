import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { PhoneApprove } from "@/app/signin/phone/PhoneApprove";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileUnlockPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/unlock/");
  const { code } = await searchParams;
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Unlock a wall</h1>
      <p className="text-sm text-zinc-600">Scan or type the code on the display, then pick which screen this is.</p>
      <PhoneApprove initialCode={code ?? null} signedInAs={session.email} />
    </div>
  );
}
