import "server-only";

import type { DashboardConfig } from "@/lib/config/schema";
import { nameCase } from "@/lib/titleCase";

import type { Session } from "./auth";

/**
 * The name shown in Settings and signed on the assistant's notes: their first name from their sign-in, or the start of
 * their email (never the whole address, since notes are read on the kitchen wall).
 */
export function connectionName(session: Session, config: DashboardConfig): string {
  const first = (session.name ?? session.email.split("@")[0]!.split(/[._+-]/)[0]!).trim().split(/\s+/)[0]!;
  const member = config.familyPeople.people.find((p) => p.name.split(/\s+/)[0]!.toLowerCase() === first.toLowerCase());
  return (member?.name ?? nameCase(first) ?? "Family").slice(0, 30) || "Family";
}
