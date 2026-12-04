import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { legacyRemoteTarget } from "@/lib/legacyRemote";
import { signInHref } from "@/lib/site";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

// The old /m/ "Wall remote" was folded into the app home on 2026-12-03 (see src/lib/legacyRemote.ts).
export default async function LegacyRemote({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const [{ path }, { code }] = await Promise.all([params, searchParams]);
  const target = legacyRemoteTarget(path ?? [], Array.isArray(code) ? code[0] : code);
  // Fragments never reach the app's server page, so carry the tab through sign-in here.
  if (target.includes("#") && !(await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value))) {
    redirect(signInHref(target, (await headers()).get("user-agent") ?? ""));
  }
  redirect(target);
}
