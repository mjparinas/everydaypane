import "server-only";

import { COMEBACK_STEPS, comebackMail, dueComebackStep } from "@/lib/comebackEmail";

import { LEGACY_ACCOUNT_ID } from "./accounts";
import { getAutomations } from "./adminAutomations";
import { query, run } from "./db";
import { dayNumber, localDay, localHour, sendClaimed, seriesMail, zoneLookup } from "./emailSeries";
import { env } from "./env";
import type { OutgoingMail } from "./mail";
import { unsubscribeUrl } from "./onboarding";

// Post-lapse comeback emails (day 3 and 14): runs from the same hourly job as getting-started mail, shares unsub/opt-out,
// onboarding_sends claims, and the Automations › onboarding switch.

const COMEBACK_IDS = new Set<string>(COMEBACK_STEPS);
/** Do not pitch households whose access ended more than this long ago. */
const LAPSE_WINDOW_MS = 45 * 86_400_000;

interface Candidate {
  account_id: string;
  trial_ends_at: number | null;
  household_lapsed_at: number | null;
  email: string;
}

async function lapseAt(c: Candidate, now: number): Promise<number | null> {
  const trial = c.trial_ends_at === null ? null : Number(c.trial_ends_at);
  const stamped = c.household_lapsed_at === null ? null : Number(c.household_lapsed_at);
  if (stamped !== null && stamped <= now) return stamped;
  if (trial !== null && trial <= now) {
    await run("UPDATE accounts SET household_lapsed_at = ? WHERE id = ? AND household_lapsed_at IS NULL", [trial, c.account_id]);
    return trial;
  }
  return null;
}

export type ComebackDue = { c: Candidate; mail: OutgoingMail; step: string };

/** Households due a comeback email this hour; does not claim or send. */
export async function gatherComebackDue(
  now: number,
  postal: string,
  sentRows: { account_id: string; email: string; step: string; sent_at: number }[],
  zoneOf: (accountId: string) => Promise<string>,
  skipKeys: ReadonlySet<string>,
): Promise<ComebackDue[]> {
  const since = now - LAPSE_WINDOW_MS;
  const candidates = await query<Candidate>(
    `SELECT a.id AS account_id, a.trial_ends_at, a.household_lapsed_at, m.email FROM accounts a
     JOIN account_members m ON m.account_id = a.id AND m.role = 'admin'
     WHERE a.plan = 'free' AND a.id != ?
       AND (a.household_lapsed_at >= ? OR (a.trial_ends_at IS NOT NULL AND a.trial_ends_at >= ? AND a.trial_ends_at <= ?))
       AND NOT EXISTS (SELECT 1 FROM email_optouts o WHERE o.email = m.email AND o.kind = 'onboarding')`,
    [LEGACY_ACCOUNT_ID, since, since, now],
  );
  if (!candidates.length) return [];

  const comebackSent = new Map<string, string[]>();
  for (const r of sentRows) {
    if (!COMEBACK_IDS.has(r.step)) continue;
    const k = `${r.account_id} ${r.email}`;
    comebackSent.set(k, [...(comebackSent.get(k) ?? []), r.step]);
  }

  const due: ComebackDue[] = [];
  for (const c of candidates) {
    const key = `${c.account_id} ${c.email}`;
    if (skipKeys.has(key)) continue;
    const at = await lapseAt(c, now);
    if (at === null || at < since) continue;
    const tz = await zoneOf(c.account_id);
    if (
      sentRows.some((r) => r.account_id === c.account_id && r.email === c.email && localDay(Number(r.sent_at), tz) === localDay(now, tz))
    ) {
      continue;
    }
    const daysSince = dayNumber(localDay(now, tz)) - dayNumber(localDay(at, tz));
    const step = dueComebackStep(daysSince, new Set(comebackSent.get(key) ?? []), localHour(now, tz));
    if (!step) continue;
    const unsub = unsubscribeUrl(c.email);
    const mail = comebackMail({
      step,
      siteUrl: env.siteUrl(),
      unsubscribeUrl: unsub,
      postalAddress: postal,
    });
    due.push({
      c,
      step,
      mail: seriesMail(c.email, unsub, mail),
    });
  }
  return due;
}

export function sendClaimedComeback(due: ComebackDue[], now: number, send: typeof fetch): Promise<number> {
  return sendClaimed(due, now, send, (_, offset) => `comeback-${now}-${offset}`);
}

/** Standalone run (tests); production uses gatherComebackDue inside runOnboarding. */
export async function runComeback(now = Date.now(), send: typeof fetch = fetch): Promise<{ sent: number; reason?: string }> {
  if (!(await getAutomations()).onboarding) return { sent: 0, reason: "off" };
  const postal = env.mailPostalAddress();
  if (!postal) {
    if (env.isProduction()) return { sent: 0, reason: "MAIL_POSTAL_ADDRESS not set" };
  }
  const zoneOf = zoneLookup();
  const sentRows = await query<{ account_id: string; email: string; step: string; sent_at: number }>(
    "SELECT account_id, email, step, sent_at FROM onboarding_sends",
  );
  const due = await gatherComebackDue(now, postal || "(postal address not set)", sentRows, zoneOf, new Set());
  const sent = await sendClaimedComeback(due, now, send);
  return { sent };
}
