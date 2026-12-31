# Everydaypane launch & growth

Living go-to-market checklist for Melvin and agents. Update this file when a launch criterion lands or a decision changes. Product rules still live in `AGENTS.md`.

**Measurement (privacy-first):** Google Search Console (organic), Stripe Dashboard (paid), platform `/admin/` (households, Revenue, cookieless Traffic from `SiteBeacon`). No third-party analytics cookies; first-party page views are hashed daily and disclosed on `/privacy/`.

---

## Launch criteria

| Criterion | Status | Notes |
| --- | --- | --- |
| Public Free signup | Done in product | Clerk Account Portal (`SIGNUP_PATH`); `user.created` webhook seeds the household |
| Free / Household copy matches `plans.ts` | Done in product | 2 displays, 1 view, 2 calendars; paid plan named **Household** |
| Privacy & Terms for public accounts | Done in product | Self-serve Free; Stripe Household; no “env allowlist only” |
| Household Upgrade + Customer Portal | Done in product | Settings › Plan (`PlanSettingsCard`) + upgrade dialog from soft CTAs |
| RSS alternate + Privacy chrome | Done in product | Blog metadata; Privacy uses `SiteChrome` + `pageMeta` |
| Stripe account, prices, webhook and keys as Worker secrets | Done | Live keys on the Worker; steps in [`docs/stripe.md`](stripe.md) (Melvin, 2026-11-29) |
| Yearly Stripe price | Done in product | `STRIPE_PRICE_ID_YEARLY`; the upgrade dialog offers Yearly/Monthly once it's set |
| Sales tax | Decided | Collect GST/HST through Stripe Tax (Melvin, 2026-12-03): add registrations in Stripe Tax, then set `STRIPE_AUTOMATIC_TAX=1` as a Worker secret |
| Domain `everydaypane.com` + `NEXT_PUBLIC_SITE_URL` | Done | On Cloudflare; see [Domain & email cutover](#domain--email-cutover) (Melvin, 2026-11-29) |
| Resend `MAIL_FROM` / contact on everydaypane.com | Done | Domain verified; OAuth redirects updated for connected providers (Melvin, 2026-11-29) |
| Production funnel smoke (signup → wall → checkout) | Done | Free signup, display unlock and Household checkout checked on production (Melvin, 2026-11-29) |
| Google Search Console + sitemap | Done | Property added and sitemap submitted (Melvin, 2026-12-03) |
| Soft launch (invite Free users) | Ongoing | Under way since 2026-12-03 (Melvin); friends/family + a few HA users |
| Public launch day | Cadence | After soft launch + 2–4 weeks content |

---

## Funnel

```
Visit marketing → Start free (Clerk Account Portal)
  → household created by the Clerk webhook → /household/
  → Displays: add display, copy /d/… URL
  → (optional) Settings › Plan → Household Checkout / Portal (or in-app upgrade dialog)
```

Upgrade moments: Free hits view / widget / calendar / display limits (`planGates.ts`); soft Household CTAs and Settings › Plan.

---

## Keyword clusters & content backlog

Ship about one guide or compare refresh every 1–2 weeks in `src/content/posts.ts`. Each post already ends with a Free CTA.

| Cluster | Target pages | Backlog ideas |
| --- | --- | --- |
| Category | `/`, `/features/`, `/pricing/` | “family wall dashboard”, “kitchen display dashboard” |
| Alternatives | `/compare/dakboard/`, blog compares | Refresh facts quarterly; AlternativeTo outreach |
| Local BC | Guides + features | TransLink, BC Ferries, Langley garbage, Alert Ready interlinks |
| How-to | Blog guides | Wall panel / Chromecast / Fire tablet start page (see `setup-wall-display`) |

**Do not** invent widgets for SEO — extend marketing, compare and blog only.

---

## Free promotion playbook

Execute manually; no spam. Lead with Free tier and BC / Home Assistant strengths.

| Channel | When | Notes |
| --- | --- | --- |
| Soft launch | Ongoing | Friends/family + a few HA users; fix friction |
| Reddit | Soft → public | r/homeassistant, r/selfhosted, r/homelab, r/MagicMirror, regional BC — value posts, not ads |
| HA / MagicMirror forums | Soft → public | “Alongside HA”, not a replacement |
| Indie Hackers / HN Show HN | Public launch day | After domain + signup polished |
| Product Hunt (or similar) | Public launch day | One coordinated day |
| Directories | After public | AlternativeTo; G2 later; “DAKboard alternatives” listicles |
| Blog / RSS | Ongoing | Share each new guide |
| Personal proof | Anytime | Template screenshots only — no private family photos |

**Cadence:** soft launch (signup + Free) → 2–4 weeks content/SEO → public launch day.

---

## Domain & email cutover

Melvin-owned ops (code defaults already favour everydaypane.com where set).

1. ~~Point **everydaypane.com** (and www) at the Cloudflare Worker; set `NEXT_PUBLIC_SITE_URL`.~~ Done (Melvin, 2026-11-29).
2. ~~Verify Resend for `hello@everydaypane.com`; set `MAIL_FROM`. Keep `CONTACT_EMAIL` in `src/lib/site.ts` aligned.~~ Done (Melvin, 2026-11-29).
3. ~~Update OAuth redirect URIs for connected providers.~~ Done (Melvin, 2026-11-29).
4. ~~Add the property in Google Search Console; submit `https://www.everydaypane.com/sitemap.xml`.~~ Done (Melvin, 2026-12-03).
5. ~~Keep `pane.getliftsmith.com` as a permanent redirect to everydaypane.com.~~ Won't be done (Melvin, 2026-12-03): no redirect from the old address.

Open decisions: exact public launch date. Decided: GST/HST is collected through Stripe Tax (Melvin, 2026-12-03).

---

## Related code

- Plans: `src/lib/plans.ts`, `src/lib/marketingPlans.ts`
- Signup: `src/server/auth.ts` (`startSignUp`), `src/app/signin/SignInForm.tsx`
- Billing: `src/server/billing.ts`, `src/app/household/_ui/plan.tsx` (`PlanSettingsCard`, upgrade dialog)
- SEO: `src/lib/pageMeta.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `/llms.txt` (`src/lib/llmsTxt.ts`)
