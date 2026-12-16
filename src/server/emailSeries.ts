import "server-only";

import { zonedFormatter } from "@/lib/timeZone";

import { loadConfig } from "./config";
import { run } from "./db";
import { sendEmailBatch, type OutgoingMail } from "./mail";

// What the getting-started, trial-ending and comeback emails (src/server/onboarding.ts, src/server/comeback.ts) share:
// the household's local day and hour, and claiming each email in onboarding_sends before it goes to Resend.

const BATCH = 100;

export function localDay(at: number, timeZone: string): string {
  const parts = zonedFormatter(timeZone, { year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function localHour(at: number, timeZone: string): number {
  const parts = zonedFormatter(timeZone, { hour: "2-digit", hourCycle: "h23" }).formatToParts(at);
  return Number(parts.find((p) => p.type === "hour")?.value ?? "0");
}

export const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/** Each household's time zone from its settings, read at most once per run. */
export function zoneLookup(): (accountId: string) => Promise<string> {
  const zones = new Map<string, string>();
  return async (accountId) => {
    let tz = zones.get(accountId);
    if (!tz) {
      tz = (await loadConfig(accountId)).config.location.timeZone || "America/Vancouver";
      zones.set(accountId, tz);
    }
    return tz;
  };
}

export interface DueMail {
  c: { account_id: string; email: string };
  step: string;
  mail: OutgoingMail;
}

/** Sends in batches of 100. Each email is claimed (a row in onboarding_sends) first; a row another run already holds
 * means that one is sending it. A batch Resend refuses is handed back, so the next run tries again. */
export async function sendClaimed<T extends DueMail>(
  due: T[],
  now: number,
  send: typeof fetch,
  idempotencyKey: (mine: T[], offset: number) => string,
): Promise<number> {
  let sent = 0;
  for (let i = 0; i < due.length; i += BATCH) {
    const chunk = due.slice(i, i + BATCH);
    const mine: T[] = [];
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
      idempotencyKey(mine, i),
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

/** The email to one admin, with one-click unsubscribe headers (RFC 8058). */
export function seriesMail(to: string, unsubscribeUrl: string, mail: Omit<OutgoingMail, "to" | "headers">): OutgoingMail {
  return {
    to,
    ...mail,
    headers: { "List-Unsubscribe": `<${unsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}
