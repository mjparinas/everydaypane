import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { WIDGETS } from "@/lib/config/widgets";
import {
  ASSISTANTS_ANNOUNCEMENT,
  ASSISTANTS_SHIPPED,
  dueStep,
  liveSteps,
  ONBOARDING,
  ONBOARDING_SINCE,
  type OnboardingStep,
  type SentStep,
} from "@/lib/onboarding";
import { onboardingMail } from "@/lib/onboardingEmail";
import { effectivePlan, isFreeWidgetType, type PlanId } from "@/lib/plans";
import { dueTrialStep, TRIAL_STEPS, trialMail, type TrialUsage } from "@/lib/trialEmail";

import { LEGACY_ACCOUNT_ID } from "./accounts";
import { getAutomations } from "./adminAutomations";
import { gatherComebackDue } from "./comeback";
import { loadConfig } from "./config";
import { query, run } from "./db";
import { dayNumber, localDay, localHour, sendClaimed, seriesMail, zoneLookup } from "./emailSeries";
import { env } from "./env";
import { flagsOff } from "./featureFlags";
import type { OutgoingMail } from "./mail";

// Sends the getting-started emails (src/lib/onboarding.ts) from the hourly job (/api/cron/admin/). Built for a busy
// hour: one query finds every household still in the series with its admins, one finds what they've had, one finds
// who unsubscribed; settings are read only for households with something due, and everything due goes to Resend in
// batches of 100. Each email is claimed (a row in onboarding_sends) before it's sent and handed back if Resend refuses,
// so overlapping or repeated runs never send one twice.

const KIND = "onboarding";
/** Local hours the announcement may go out. */
const SEND_HOUR = 10;
const LATEST_HOUR = 20;
/** Long enough for 19 emails a day apart with room for missed runs; older households drop out of the query. */
const WINDOW_MS = 45 * 86_400_000;

function unsubscribeToken(email: string): string {
  const secret = env.sessionSecret();
  if (secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return createHmac("sha256", secret).update(`unsubscribe:${KIND}:${email.toLowerCase()}`).digest("base64url").slice(0, 32);
}

export function unsubscribeUrl(email: string): string {
  return `${env.siteUrl()}/api/email/unsubscribe/?e=${encodeURIComponent(email)}&t=${unsubscribeToken(email)}`;
}

export function validUnsubscribe(email: string, token: string): boolean {
  if (!email.includes("@")) return false;
  const a = Buffer.from(unsubscribeToken(email));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Records the opt-out. Idempotent: a second click (or a mail scanner's) changes nothing. */
export async function unsubscribe(email: string, now = Date.now()): Promise<void> {
  await run("INSERT OR IGNORE INTO email_optouts (email, kind, at) VALUES (?, ?, ?)", [email.toLowerCase(), KIND, now]);
}

export async function isUnsubscribed(email: string): Promise<boolean> {
  return (await query("SELECT 1 FROM email_optouts WHERE email = ? AND kind = ?", [email.toLowerCase(), KIND])).length > 0;
}

interface Candidate {
  account_id: string;
  plan: string;
  created_at: number;
  trial_ends_at: number | null;
  email: string;
}

const TRIAL_IDS = new Set<string>(TRIAL_STEPS);

/** What a household did with Household during its trial, for the trial-ending emails (src/lib/trialEmail.ts). */
export async function trialUsage(accountId: string, since: number): Promise<TrialUsage> {
  const count = async (sql: string, args: (string | number)[]) => Number((await query<{ n: number }>(sql, args))[0]?.n ?? 0);
  const [messages, shopping, meals, chores, photos, displays, { config }] = await Promise.all([
    count("SELECT COUNT(*) AS n FROM messages WHERE account_id = ? AND created_at >= ?", [accountId, since]),
    count("SELECT COUNT(*) AS n FROM shopping WHERE account_id = ? AND added_at >= ?", [accountId, since]),
    count("SELECT COUNT(*) AS n FROM account_meals WHERE account_id = ? AND updated_at >= ? AND text != ''", [accountId, since]),
    count("SELECT COUNT(*) AS n FROM account_chores_done WHERE account_id = ? AND done_at >= ?", [accountId, since]),
    count("SELECT COUNT(*) AS n FROM photos WHERE account_id = ? AND added_at >= ?", [accountId, since]),
    count("SELECT COUNT(*) AS n FROM devices WHERE account_id = ?", [accountId]),
    loadConfig(accountId),
  ]);
  const widgets = [
    ...new Set(config.views.flatMap((v) => v.widgets.filter((w) => !isFreeWidgetType(w.type)).map((w) => WIDGETS[w.type].label))),
  ];
  const features = [
    config.schedule.enabled ? "time-of-day schedule" : "",
    config.screenSaver.idle || config.screenSaver.night ? "screen saver" : "",
    config.messagePopups.enabled ? "message pop-ups" : "",
  ].filter(Boolean);
  return { displays, messages, shopping, meals, chores, photos, widgets, features };
}

/**
 * The one-off email about AI assistants to households that existed before them and are past the series (which carries
 * it for everyone else). Claimed in onboarding_sends like the rest, so it goes once; the same unsubscribe covers it.
 */
async function gatherAnnouncements(
  step: OnboardingStep,
  since: number,
  now: number,
  postal: string,
  zoneOf: ReturnType<typeof zoneLookup>,
) {
  const rows = await query<Candidate>(
    `SELECT a.id AS account_id, a.plan, a.created_at, a.trial_ends_at, m.email FROM accounts a
     JOIN account_members m ON m.account_id = a.id AND m.role = 'admin'
     WHERE a.created_at < ? AND a.created_at < ? AND a.id != ?
       AND NOT EXISTS (SELECT 1 FROM email_optouts o WHERE o.email = m.email AND o.kind = ?)
       AND NOT EXISTS (SELECT 1 FROM onboarding_sends s WHERE s.account_id = a.id AND s.email = m.email AND s.step IN (?, ?))`,
    [since, ASSISTANTS_SHIPPED, LEGACY_ACCOUNT_ID, KIND, ASSISTANTS_ANNOUNCEMENT, step.id],
  );
  const due: { c: Candidate; mail: OutgoingMail; step: string }[] = [];
  for (const c of rows) {
    const tz = await zoneOf(c.account_id);
    const hour = localHour(now, tz);
    if (hour < SEND_HOUR || hour > LATEST_HOUR) continue;
    const unsub = unsubscribeUrl(c.email);
    const mail = onboardingMail({
      step,
      n: 1,
      total: 1,
      announcement: true,
      plan: effectivePlan(c.plan === "paid" ? "paid" : "free", c.trial_ends_at === null ? null : Number(c.trial_ends_at), now),
      siteUrl: env.siteUrl(),
      unsubscribeUrl: unsub,
      postalAddress: postal,
    });
    due.push({ c, step: ASSISTANTS_ANNOUNCEMENT, mail: seriesMail(c.email, unsub, mail) });
  }
  return due;
}

export type OnboardingResult = { sent: number; reason?: string };

export async function runOnboarding(now = Date.now(), send: typeof fetch = fetch): Promise<OnboardingResult> {
  const automations = await getAutomations();
  if (!automations.onboarding && !automations.announceAssistants) return { sent: 0, reason: "off" };
  const postal = env.mailPostalAddress();
  if (!postal) {
    if (env.isProduction()) return { sent: 0, reason: "MAIL_POSTAL_ADDRESS not set" };
  }
  const since = Math.max(ONBOARDING_SINCE, now - WINDOW_MS);
  const candidates = await query<Candidate>(
    `SELECT a.id AS account_id, a.plan, a.created_at, a.trial_ends_at, m.email FROM accounts a
     JOIN account_members m ON m.account_id = a.id AND m.role = 'admin'
     WHERE (a.created_at >= ? OR (a.plan = 'free' AND a.trial_ends_at > ?)) AND a.id != ?
       AND NOT EXISTS (SELECT 1 FROM email_optouts o WHERE o.email = m.email AND o.kind = ?)`,
    [since, now, LEGACY_ACCOUNT_ID, KIND],
  );
  const sentRows = await query<{ account_id: string; email: string; step: string; sent_at: number }>(
    `SELECT s.account_id, s.email, s.step, s.sent_at FROM onboarding_sends s JOIN accounts a ON a.id = s.account_id
     WHERE a.created_at >= ? OR a.trial_ends_at > ?`,
    [since, now],
  );
  // The trial-ending emails share the table (and the one-a-day rule) but aren't part of the series' count.
  const sentBy = new Map<string, SentStep[]>();
  const trialSent = new Map<string, SentStep[]>();
  for (const r of sentRows) {
    const k = `${r.account_id} ${r.email}`;
    const into = TRIAL_IDS.has(r.step) ? trialSent : sentBy;
    into.set(k, [...(into.get(k) ?? []), { step: r.step, sentAt: Number(r.sent_at) }]);
  }

  const off = await flagsOff(now);
  const steps = liveSteps((f) => !off.has(f));
  const allIds = new Set(ONBOARDING.map((s) => s.id));
  const due: { c: Candidate; mail: OutgoingMail; step: string }[] = [];

  const zoneOf = zoneLookup();
  const usages = new Map<string, TrialUsage>();

  const skipToday = new Set<string>();
  for (const c of automations.onboarding ? candidates : []) {
    const key = `${c.account_id} ${c.email}`;
    const trialEnds = c.trial_ends_at === null ? null : Number(c.trial_ends_at);
    const trialing = c.plan !== "paid" && trialEnds !== null && trialEnds > now;
    const hadTrial = trialSent.get(key) ?? [];
    // Trial-ending emails first (Melvin, 2026-11-28): they're about a date, so they go ahead of a getting-started one.
    if (trialing && trialEnds !== null && trialEnds - now <= 5 * 86_400_000) {
      const tz = await zoneOf(c.account_id);
      const daysLeft = dayNumber(localDay(trialEnds, tz)) - dayNumber(localDay(now, tz));
      const step = dueTrialStep(daysLeft, new Set(hadTrial.map((x) => x.step)), localHour(now, tz));
      if (step) {
        let usage = usages.get(c.account_id);
        if (!usage) {
          usage = await trialUsage(c.account_id, trialEnds - 14 * 86_400_000);
          usages.set(c.account_id, usage);
        }
        const unsub = unsubscribeUrl(c.email);
        const mail = trialMail({
          step,
          endsOn: new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "long", day: "numeric" }).format(trialEnds),
          daysLeft,
          usage,
          siteUrl: env.siteUrl(),
          unsubscribeUrl: unsub,
          postalAddress: postal || "(postal address not set)",
        });
        due.push({
          c,
          step,
          mail: seriesMail(c.email, unsub, mail),
        });
        skipToday.add(key);
        continue;
      }
    }
    if (Number(c.created_at) < since) continue;
    const sent = sentBy.get(key) ?? [];
    // Everything had (or switched off): nothing to work out, and no settings read.
    if (steps.every((s) => sent.some((x) => x.step === s.id)) || sent.length >= allIds.size) continue;
    const tz = await zoneOf(c.account_id);
    // One email a day, counting a trial email sent today.
    if (hadTrial.some((x) => localDay(x.sentAt, tz) === localDay(now, tz))) continue;
    const next = dueStep(steps, sent, Number(c.created_at), tz, now);
    if (!next) continue;
    const unsub = unsubscribeUrl(c.email);
    const mail = onboardingMail({
      step: next.step,
      n: next.n,
      total: next.total,
      plan: effectivePlan(c.plan === "paid" ? "paid" : "free", trialEnds, now) satisfies PlanId,
      ...(trialing && trialEnds !== null
        ? { trialEndsOn: new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "long", day: "numeric" }).format(trialEnds) }
        : {}),
      siteUrl: env.siteUrl(),
      unsubscribeUrl: unsub,
      postalAddress: postal || "(postal address not set)",
    });
    due.push({
      c,
      step: next.step.id,
      mail: seriesMail(c.email, unsub, mail),
    });
    skipToday.add(key);
  }

  const comebackDue = automations.onboarding
    ? await gatherComebackDue(now, postal || "(postal address not set)", sentRows, zoneOf, skipToday)
    : [];
  for (const d of comebackDue)
    due.push({
      c: { account_id: d.c.account_id, plan: "free", created_at: 0, trial_ends_at: d.c.trial_ends_at, email: d.c.email },
      step: d.step,
      mail: d.mail,
    });

  const announcement = automations.announceAssistants && steps.find((s) => s.id === "assistants");
  if (announcement) {
    // Not on top of another email today.
    const busy = new Set(due.map((d) => d.c.email));
    const more = await gatherAnnouncements(announcement, since, now, postal || "(postal address not set)", zoneOf);
    due.push(...more.filter((d) => !busy.has(d.c.email)));
  }

  const sent = await sendClaimed(due, now, send, (mine) => {
    const key = `onboarding-${mine.map((d) => `${d.c.account_id}:${d.step}`).join(",")}`;
    // Resend keeps idempotency keys a day; a hash keeps the key short however many are in the batch.
    return `onboarding-${createHmac("sha256", "onboarding").update(key).digest("base64url")}`;
  });
  return { sent };
}
