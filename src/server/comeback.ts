import "server-only";

import { COMEBACK_STEPS, comebackMail, dueComebackStep } from "@/lib/comebackEmail";
import { zonedFormatter } from "@/lib/timeZone";

import { LEGACY_ACCOUNT_ID } from "./accounts";
import { getAutomations } from "./adminAutomations";
import { query, run } from "./db";
import { env } from "./env";
import { sendEmailBatch, type OutgoingMail } from "./mail";
import { unsubscribeUrl } from "./onboarding";

// Post-lapse comeback emails (day 3 and 14): runs from the same hourly job as getting-started mail, shares unsub/opt-out,
// onboarding_sends claims, and the Automations › onboarding switch.

const COMEBACK_IDS = new Set<string>(COMEBACK_STEPS);
/** Do not pitch households whose access ended more than this long ago. */
const LAPSE_WINDOW_MS = 45 * 86_400_000;
const BATCH = 100;

interface Candidate {
  account_id: string;
  trial_ends_at: number | null;
  household_lapsed_at: number | null;
  email: string;
}

function localDay(at: number, timeZone: string): string {
  const parts = zonedFormatter(timeZone, { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function localHour(at: number, timeZone: string): number {
  const parts = zonedFormatter(timeZone, { hour: "2-digit", hourCycle: "h23" }).formatToParts(at);
  return Number(parts.find((p) => p.type === "hour")?.value ?? "0");
}

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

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
  zones: Map<string, string>,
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
      mail: {
        to: c.email,
        ...mail,
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      },
    });
  }
  return due;
}

export async function sendClaimedComeback(due: ComebackDue[], now: number, send: typeof fetch): Promise<number> {
  let sent = 0;
  for (let i = 0; i < due.length; i += BATCH) {
    const chunk = due.slice(i, i + BATCH);
    const mine: typeof chunk = [];
    for (const d of chunk) {
      const claimed = await run("INSERT OR IGNORE INTO onboarding_sends (account_id, email, step, sent_at) VALUES (?, ?, ?, ?)", [
        d.c.account_id,
        d.c.email,
        d.step,
        now,
      ]);
      if (claimed) mine.push(d);
    }
    if (!mine.length) continue;
    const ok = await sendEmailBatch(
      mine.map((d) => d.mail),
      `comeback-${now}-${i}`,
      send,
    ).catch(() => false);
    if (ok) {
      sent += mine.length;
    } else {
      for (const d of mine)
        await run("DELETE FROM onboarding_sends WHERE account_id = ? AND email = ? AND step = ? AND sent_at = ?", [
          d.c.account_id,
          d.c.email,
          d.step,
          now,
        ]);
    }
  }
  return sent;
}

/** Standalone run (tests); production uses gatherComebackDue inside runOnboarding. */
export async function runComeback(now = Date.now(), send: typeof fetch = fetch): Promise<{ sent: number; reason?: string }> {
  if (!(await getAutomations()).onboarding) return { sent: 0, reason: "off" };
  const postal = env.mailPostalAddress();
  if (!postal) {
    if (env.isProduction()) return { sent: 0, reason: "MAIL_POSTAL_ADDRESS not set" };
  }
  const zones = new Map<string, string>();
  const { loadConfig } = await import("./config");
  const zoneOf = async (accountId: string) => {
    let tz = zones.get(accountId);
    if (!tz) {
      tz = (await loadConfig(accountId)).config.location.timeZone || "America/Vancouver";
      zones.set(accountId, tz);
    }
    return tz;
  };
  const sentRows = await query<{ account_id: string; email: string; step: string; sent_at: number }>(
    "SELECT account_id, email, step, sent_at FROM onboarding_sends",
  );
  const due = await gatherComebackDue(now, postal || "(postal address not set)", sentRows, zones, zoneOf, new Set());
  const sent = await sendClaimedComeback(due, now, send);
  return { sent };
}
