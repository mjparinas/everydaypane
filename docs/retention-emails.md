# Retention emails (Household trial & comeback)

Everydaypane borrows patterns from Fitbod (trial ending) and Math Makers (post-cancel comeback). Copy is Canadian English, one CTA, no guilt and no fake countdowns. Prices match the marketing site: **$59 a year** or **$7 a month**.

## Trial ending (day 10 & 13)

- **Code:** `src/lib/trialEmail.ts`, sent from `runOnboarding` (`src/server/onboarding.ts`).
- **Fitbod spine:** inactivity empathy on the last email, easy resume (widgets pause on Free; settings stay), **Keep Household** → `/household/#upgrade`, team sign-off, cancel-anytime note in the footer.

## Comeback (day 3 & 14 after lapse)

- **Code:** `src/lib/comebackEmail.ts`, scheduled in the same hourly cron (`/api/cron/admin/`) via `gatherComebackDue`.
- **Trigger:** `plan = free` and `household_lapsed_at` or a past `trial_ends_at` within the last 45 days. Lapse time is set when a trial ends (first run) or when Stripe moves a household to Free (`setAccountPlan`).
- **Math Makers spine:** “We're sorry to see you go”, soft hope, promo code **COMEBACK** (create in Platform › Codes if you use it), **Keep Household** CTA, “Cheers! From Team Everydaypane”.
- **Episode:** resubscribing clears lapse time and prior `comeback-3` / `comeback-14` sends so a later cancel can get the series again.
- **Unsubscribe:** same `onboarding` kind and `/api/email/unsubscribe/` as getting-started mail; pausing **Automations › Onboarding** stops comeback too.

## Staff checklist

1. Ensure `MAIL_POSTAL_ADDRESS` and Resend are configured (production).
2. Optional: in **Platform › Codes**, create a `household` code whose string matches `COMEBACK_PROMO_CODE` in `src/lib/comebackEmail.ts` (default **`COMEBACK`**). Redemption uses `redeemCode` in `src/server/adminCodes.ts` (household billing / Settings)—there is no Stripe coupon seed; production staff create the code in admin with the desired max uses.
3. Watch `onboarding_sends` for `comeback-3` and `comeback-14` if you need to debug timing.