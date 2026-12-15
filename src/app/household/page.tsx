import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { accountById } from "@/server/accounts";
import { unconfiguredFlagsNow } from "@/server/adminSystem";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";
import { loadConfig } from "@/server/config";
import { flagsOffFresh } from "@/server/featureFlags";
import { localiseFirstVisit } from "@/server/firstLocation";
import { isStaffEmail } from "@/server/staff";

import { Admin } from "./_ui/Admin";

export const metadata: Metadata = { title: "Household" };

export default async function HouseholdPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/household/");
  if (session.role !== "admin") redirect("/family/");
  const [stored, account, off] = await Promise.all([
    loadConfig(session.accountId, { repair: true }),
    accountById(session.accountId),
    flagsOffFresh(),
  ]);
  // First visit: the starter's weather and clock move from Langley to the family's own city (src/server/firstLocation.ts).
  // Never localise a corrupt document — that would Publish a blank starter over the broken JSON.
  const { config, version } = stored.corrupt
    ? stored
    : ((await localiseFirstVisit(session.accountId, stored.config, stored.version, await headers()).catch(() => null)) ?? stored);
  return (
    <Admin
      initial={config}
      version={version}
      email={session.email}
      personName={session.name}
      staff={isStaffEmail(session.email)}
      initialPlan={account?.plan ?? "free"}
      flagsOff={[...off]}
      unconfigured={unconfiguredFlagsNow()}
      corrupt={stored.corrupt === true}
    />
  );
}
