import { describe, expect, it } from "vitest";

import { query, run } from "@/server/db";
import { useTestServer } from "@/test/server";

import { createAccount, setAccountPlan } from "./accounts";
import { runComeback } from "./comeback";
import { unsubscribe } from "./onboarding";

const H = 3_600_000;
const D = 24 * H;

function fakeResend() {
  const mails: { subject: string }[] = [];
  const send = (async (_url: string | URL | Request, init?: RequestInit) => {
    const batch = JSON.parse(String(init?.body)) as { subject: string }[];
    mails.push(...batch);
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  return { mails, send };
}

describe("comeback emails", () => {
  useTestServer({
    RESEND_API_KEY: "re_test",
    MAIL_POSTAL_ADDRESS: "1 Main St, Langley BC",
    NEXT_PUBLIC_SITE_URL: "https://www.everydaypane.com",
  });

  it("sends day 3 and day 14 after a trial lapses", async () => {
    const signup = Date.UTC(2026, 10, 1, 18); // 10 AM Vancouver
    await createAccount("Home", "lapsed@example.com", signup);
    const trialEnd = signup + 14 * D;
    await run("UPDATE accounts SET trial_ends_at = ? WHERE id = (SELECT id FROM accounts WHERE name = 'Home')", [trialEnd]);
    const day3 = trialEnd + 3 * D + H;
    const r1 = fakeResend();
    expect(await runComeback(day3, r1.send)).toEqual({ sent: 1 });
    expect(r1.mails[0]!.subject).toBe("We're sorry to see you go");

    const day3again = day3 + 2 * H;
    expect(await runComeback(day3again, fakeResend().send)).toEqual({ sent: 0 });

    const day14 = trialEnd + 14 * D + H;
    const r2 = fakeResend();
    expect(await runComeback(day14, r2.send)).toEqual({ sent: 1 });
    expect(r2.mails[0]!.subject).toBe("Would you give Household another try?");
  });

  it("starts a new episode after resubscribe", async () => {
    const signup = Date.UTC(2026, 10, 5, 18);
    const acct = await createAccount("Home", "again@example.com", signup);
    const trialEnd = signup + 14 * D;
    await run("UPDATE accounts SET trial_ends_at = ? WHERE id = ?", [trialEnd, acct.id]);
    const day3 = trialEnd + 3 * D + H;
    expect(await runComeback(day3, fakeResend().send)).toEqual({ sent: 1 });
    await setAccountPlan(acct.id, "paid");
    await setAccountPlan(acct.id, "free", day3 + 5 * D);
    const next3 = day3 + 5 * D + 3 * D + H;
    const r = fakeResend();
    expect(await runComeback(next3, r.send)).toEqual({ sent: 1 });
    expect(r.mails[0]!.subject).toBe("We're sorry to see you go");
  });

  it("respects unsubscribe", async () => {
    const signup = Date.UTC(2026, 10, 8, 18);
    await createAccount("Home", "gone@example.com", signup);
    const trialEnd = signup + 14 * D;
    await run("UPDATE accounts SET trial_ends_at = ? WHERE id = (SELECT id FROM accounts WHERE name = 'Home')", [trialEnd]);
    await unsubscribe("gone@example.com");
    expect(await runComeback(trialEnd + 3 * D + H, fakeResend().send)).toEqual({ sent: 0 });
  });

  it("does not send while still on Household", async () => {
    const signup = Date.UTC(2026, 10, 9, 18);
    const acct = await createAccount("Home", "paid@example.com", signup);
    await setAccountPlan(acct.id, "paid");
    expect(await runComeback(signup + 20 * D, fakeResend().send)).toEqual({ sent: 0 });
    expect(await query("SELECT * FROM onboarding_sends WHERE step LIKE 'comeback-%'")).toHaveLength(0);
  });
});
