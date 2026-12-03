import type { Metadata } from "next";
import Link from "next/link";

import { TrialCta } from "@/components/site/CheckoutButtons";
import { Check, JsonLd, organizationJsonLd, SitePage } from "@/components/site/SiteChrome";
import { MARKETING_PLAN_TABLE, MARKETING_PLANS, usd, yearlySavings } from "@/lib/marketingPlans";
import { pageMeta } from "@/lib/pageMeta";
import { SIGNUP_PATH, SITE_URL } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "Pricing",
  description:
    "Everydaypane Free vs Household. Try Household free for 14 days, no card; then $59/year for every widget, or stay on Free with 2 displays. No ads.",
  path: "/pricing/",
});

export default function PricingPage() {
  const paid = MARKETING_PLANS.find((p) => p.id === "paid")!;
  const free = MARKETING_PLANS.find((p) => p.id === "free")!;
  const savings = yearlySavings(paid);
  return (
    <SitePage wide>
      <JsonLd
        data={[
          organizationJsonLd(),
          {
            "@context": "https://schema.org",
            "@type": "Product",
            name: "Everydaypane Household",
            description: paid.blurb,
            offers: {
              "@type": "Offer",
              price: String(paid.priceYearly),
              priceCurrency: "USD",
              url: `${SITE_URL}/pricing/`,
            },
          },
        ]}
      />
      <h1 className="font-display max-w-3xl text-4xl leading-tight font-extrabold tracking-tight text-balance sm:text-5xl">
        Try Household Free for 14 Days
      </h1>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-soft sm:text-lg">
        Every new household starts on Household with no card. Subscribe after the trial or stay on Free forever. No ads on either plan.
      </p>

      <div className="mt-7 grid gap-4 md:grid-cols-2 md:gap-x-5 md:gap-y-0">
        {[paid, free].map((p) => (
          <article
            key={p.id}
            aria-labelledby={`plan-${p.id}`}
            className={`card grid content-start sm:p-6 md:row-span-4 md:grid-rows-subgrid ${p.highlighted ? "border-brand/60" : ""}`}
          >
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 id={`plan-${p.id}`} className="font-display text-2xl font-extrabold tracking-tight">
                  {p.name}
                </h2>
                {p.badge ? <span className="rounded-full bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">{p.badge}</span> : null}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-soft">{p.blurb}</p>
            </div>
            <div className="mt-4">
              <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-display text-5xl leading-none font-extrabold tracking-tight tabular-nums">{usd(p.priceYearly)}</span>
                {p.id === "paid" ? <span className="text-sm font-semibold text-soft">USD / year</span> : null}
              </p>
              {p.id === "paid" ? (
                <div className="mt-2 text-sm leading-relaxed text-soft">
                  <p>About {usd(p.priceYearly / 12)} USD per month, billed yearly.</p>
                  <p>
                    Save {usd(savings.dollars)} a year vs. {usd(p.priceMonthly)} USD monthly.
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-soft">2 displays · 1 view · essentials</p>
              )}
            </div>
            {p.id === "paid" ? (
              <TrialCta plan={p} />
            ) : (
              <div className="mt-6 grid content-start gap-2">
                <Link
                  href={SIGNUP_PATH}
                  className="btn-ghost min-h-12 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {p.cta}
                </Link>
                {p.ctaNote ? <p className="text-sm text-soft">{p.ctaNote}</p> : null}
              </div>
            )}
            <ul className="mt-4 space-y-2 self-start border-t border-line pt-4 text-sm leading-relaxed">
              {p.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check />
                  {f}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <section className="mt-10 sm:mt-12">
        <h2 className="font-display text-2xl font-extrabold tracking-tight">How the Trial Works</h2>
        <ol className="mt-4 grid divide-y divide-line rounded-2xl border border-line bg-panel text-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            ["Today", "Sign up and every Household widget is on. No card."],
            ["Day 10", "We email what your family used, so you can decide."],
            ["Day 14", "Subscribe to keep it, or the wall goes back to Free. Nothing is deleted."],
          ].map(([when, what]) => (
            <li key={when} className="grid grid-cols-[3.5rem_1fr] gap-2 px-4 py-3 sm:block sm:p-5">
              <p className="font-extrabold text-brand">{when}</p>
              <p className="leading-relaxed text-soft sm:mt-1">{what}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-10 sm:mt-12">
        <h2 id="compare-plans" className="font-display text-2xl font-extrabold tracking-tight">
          Compare Plans
        </h2>
        <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-panel">
          <table aria-labelledby="compare-plans" className="w-full table-fixed text-sm">
            <colgroup>
              <col className="w-[46%] sm:w-3/5" />
              <col className="w-[29%] bg-brand/5 sm:w-1/5" />
              <col />
            </colgroup>
            <thead className="border-b border-line text-xs sm:text-sm">
              <tr>
                <th scope="col" className="px-3 py-3 text-left sm:px-5">
                  Feature
                </th>
                <th scope="col" className="px-1 py-3 text-brand">
                  Household
                </th>
                <th scope="col" className="px-1 py-3">
                  Free
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {MARKETING_PLAN_TABLE.map((row) => (
                <tr key={row.feature}>
                  <th scope="row" className="px-3 py-3 text-left font-medium sm:px-5">
                    {row.feature}
                  </th>
                  <td className="px-1 py-3 text-center font-semibold tabular-nums">
                    <PlanAvailability value={row.paid} />
                  </td>
                  <td className="px-1 py-3 text-center text-soft tabular-nums">
                    <PlanAvailability value={row.free} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10 grid items-center gap-5 rounded-2xl border border-brand/20 bg-brand/5 p-5 sm:mt-12 sm:p-7 lg:grid-cols-[1fr_auto]">
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight">Try Household Free for 14 Days</h2>
          <p className="mt-2 text-sm leading-relaxed text-soft">
            Every widget on every screen. No card needed, and Free forever unless you subscribe.
          </p>
        </div>
        <Link
          href={SIGNUP_PATH}
          data-cta="pricing-end"
          data-track="start_free"
          className="btn-primary min-h-12 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:justify-self-start"
        >
          Start Your 14-Day Free Trial
        </Link>
      </section>
    </SitePage>
  );
}

function PlanAvailability({ value }: { value: string | boolean }) {
  if (typeof value === "string") return value;
  return (
    <span className="inline-flex items-center justify-center">
      <span className="sr-only">{value ? "Included" : "Not included"}</span>
      {value ? <Check /> : <span aria-hidden>—</span>}
    </span>
  );
}
