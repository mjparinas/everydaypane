import { BRAND } from "./brand";
import { EMAIL, emailHtml, escapeHtml } from "./email";
import { MARKETING_PLANS } from "./marketingPlans";

// Post-lapse comeback emails (Math Makers spine): apology, soft hope, COMEBACK promo, team sign-off. Day 3 and day 14
// after Household access ends; same chrome as onboarding (src/lib/email.ts). No fake urgency.

export type ComebackStep = "comeback-3" | "comeback-14";
export const COMEBACK_STEPS: readonly ComebackStep[] = ["comeback-3", "comeback-14"];

/** Redeem at Household › billing; staff can create or extend the row in Platform › Codes. */
export const COMEBACK_PROMO_CODE = "COMEBACK";

export interface ComebackMailInput {
  step: ComebackStep;
  siteUrl: string;
  unsubscribeUrl: string;
  postalAddress: string;
}

const household = MARKETING_PLANS.find((p) => p.id === "paid")!;

export function comebackMail(m: ComebackMailInput): { subject: string; text: string; html: string } {
  const followUp = m.step === "comeback-14";
  const subject = followUp ? "Would you give Household another try?" : "We're sorry to see you go";
  const title = followUp ? "Your wall is still waiting" : "We're sorry to see you go";
  const hope = followUp
    ? "It has been a couple of weeks since Household paused on your wall. We still hope the kitchen felt like the family's shared brain."
    : "Secretly, we hope your kitchen wall still felt like the family's shared brain.";
  const ask = followUp
    ? "If you're ready, Household is still $59 a year (about $4.92 a month) or $7 a month — and nothing you set up was deleted."
    : "Would you be willing to give Household another try? Nothing you set up was deleted — subscribe and it all stays as it is.";
  const price = `Household is $${household.priceYearly} a year (about $${(household.priceYearly / 12).toFixed(2)} a month) or $${household.priceMonthly} a month.`;
  const cta = { label: "Keep Household", href: `${m.siteUrl}/household/#upgrade` };
  const preheader = followUp
    ? `Redeem ${COMEBACK_PROMO_CODE} at checkout · ${price}`
    : `Use ${COMEBACK_PROMO_CODE} at checkout when you're ready.`;
  const why = "You're getting this because your household no longer has Household.";

  const text = [
    followUp ? "Household · Checking in" : "Household · Comeback",
    title,
    "",
    hope,
    "",
    ask,
    "",
    `Promo code: ${COMEBACK_PROMO_CODE} (enter it at checkout or under Household billing).`,
    followUp ? "" : "Your notes, chores and widgets are still where you left them; they only pause on Free.",
    followUp ? price : "",
    "",
    `${cta.label}: ${cta.href}`,
    "",
    "Cheers!",
    `From Team ${BRAND.name}`,
    "",
    "--",
    why,
    `Unsubscribe from these emails: ${m.unsubscribeUrl}`,
    `${BRAND.name}, ${m.postalAddress}`,
  ]
    .filter(Boolean)
    .join("\n");

  const p = (s: string) => `<p style="margin:0 0 14px">${escapeHtml(s)}</p>`;
  const codeBox = `<p style="margin:14px 0;padding:14px 18px;border-radius:12px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:18px;font-weight:700;letter-spacing:0.08em;text-align:center;background:#f0f4ff;border:1px solid #c5d0f5;color:${EMAIL.ink}">${escapeHtml(COMEBACK_PROMO_CODE)}</p>`;
  const bodyHtml = [
    p(hope),
    p(ask),
    p(`Use this code at checkout:`),
    codeBox,
    followUp
      ? `<p style="margin:0 0 14px;padding:12px 14px;border-radius:12px;font-size:14px;line-height:1.5;background:#fff7e6;border:1px solid #f5d08a;color:#7a4b00"><strong>Household plan.</strong> ${escapeHtml(price)}</p>`
      : p("Your notes, chores and widgets are still where you left them; they only pause on Free."),
  ].join("");
  const unsub = escapeHtml(m.unsubscribeUrl);
  const html = emailHtml({
    preheader,
    title,
    bodyHtml,
    cta,
    accent: EMAIL.brand,
    kicker: {
      text: followUp ? "Household · Checking in" : "Household · Comeback",
      pill: { label: "Household", bg: "#e8edff", ink: "#2a3796" },
    },
    footnote: `Cheers!\nFrom Team ${BRAND.name}`,
    legalHtml: `${escapeHtml(why)}<br><a href="${unsub}" style="color:${EMAIL.soft}">Unsubscribe from these emails</a> · ${escapeHtml(BRAND.name)}, ${escapeHtml(m.postalAddress)}`,
  });
  return { subject, text, html };
}

/**
 * Day 3 and day 14 after lapse (calendar days in the household time zone), 10 AM–9 PM local. Missed day 3 is sent before
 * day 14 if both are still due.
 */
export function dueComebackStep(daysSinceLapse: number, sent: ReadonlySet<string>, localHour: number): ComebackStep | null {
  if (daysSinceLapse < 3 || localHour < 10 || localHour > 20) return null;
  if (!sent.has("comeback-3")) return "comeback-3";
  if (daysSinceLapse >= 14 && !sent.has("comeback-14")) return "comeback-14";
  return null;
}
