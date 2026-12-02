import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Check, CtaBanner, SitePage } from "@/components/site/SiteChrome";
import { COMPETITORS } from "@/lib/compare";
import { pageMeta } from "@/lib/pageMeta";

export const metadata: Metadata = pageMeta({
  title: "Compare Everydaypane",
  description:
    "Everydaypane vs DAKboard, MagicMirror, Skylight, Echo Show, Hearth and Cozyla — fair feature comparisons for family wall dashboards.",
  path: "/compare/",
});

export default function CompareIndex() {
  const [first, ...rest] = COMPETITORS;

  return (
    <SitePage wide>
      <section className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center">
        <div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">How Everydaypane Stacks Up</h1>
          <p className="mt-4 max-w-xl text-lg text-soft">
            Facts checked against vendor pages on 2026-11-23. We say when the other product is the better pick.
          </p>
          <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-soft">
            {["Any browser, any screen", "Free plan, no ads", "7 side-by-side matrices"].map((item) => (
              <li key={item} className="flex items-start gap-1.5">
                <Check />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <figure className="pane-mock">
          <div className="pane-bezel">
            <div className="pane-chrome" aria-hidden>
              <span />
              <span />
              <span />
            </div>
            <Image
              src="/features/time-of-day.png"
              alt="Four Everydaypane wall views across the day: Morning, Afternoon, Evening and Overnight"
              width={1920}
              height={1200}
              priority
              sizes="(max-width: 1024px) 100vw, 600px"
              className="pane-shot"
            />
          </div>
          <figcaption className="mt-2.5 text-center text-sm text-soft">
            One Everydaypane wall from morning to night — no appliance required.
          </figcaption>
        </figure>
      </section>

      <section aria-label="Competitor comparisons" className="mt-14">
        <ul className="grid gap-6 sm:grid-cols-2">
          {first ? (
            <li className="sm:col-span-2">
              <Link
                href={`/compare/${first.slug}/`}
                className="group card grid overflow-hidden p-0 transition-colors hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg focus-visible:outline-none md:grid-cols-[1.15fr_1fr]"
              >
                <div className="flex items-center justify-center border-b border-line bg-[#0b1220] p-3 sm:p-4 md:border-r md:border-b-0">
                  <div className="w-full overflow-hidden rounded-lg ring-1 ring-white/10">
                    <Image
                      src={first.image.src}
                      alt={first.image.alt}
                      width={first.image.width}
                      height={first.image.height}
                      sizes="(max-width: 768px) 100vw, 600px"
                      className="block h-auto w-full transition-transform duration-300 ease-out group-hover:scale-[1.015] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </div>
                </div>
                <div className="flex flex-col justify-center p-6 sm:p-8">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">vs {first.name}</h2>
                    <span className="text-xs font-medium text-soft">{first.category}</span>
                  </div>
                  <p className="mt-3 text-base leading-relaxed text-soft">{first.summary}</p>
                  <p className="mt-3 text-sm leading-relaxed text-soft">{first.ourEdge}</p>
                  <p className="mt-5 text-sm font-semibold text-brand underline-offset-4 group-hover:underline">Read the comparison →</p>
                </div>
              </Link>
            </li>
          ) : null}

          {rest.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/compare/${c.slug}/`}
                className="group card flex h-full flex-col overflow-hidden p-0 transition-colors hover:border-brand/50 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-bg focus-visible:outline-none"
              >
                <div className="border-b border-line bg-[#0b1220] p-2.5 sm:p-3">
                  <div className="relative aspect-[16/9] overflow-hidden rounded-lg bg-[#111827] ring-1 ring-white/10">
                    <Image
                      src={c.image.src}
                      alt={c.image.alt}
                      fill
                      sizes="(max-width: 640px) 100vw, 540px"
                      className="object-cover object-top transition-transform duration-300 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                    />
                  </div>
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-display text-xl font-bold tracking-tight">vs {c.name}</h2>
                    <span className="shrink-0 text-xs font-medium text-soft">{c.category}</span>
                  </div>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-soft">{c.summary}</p>
                  <p className="mt-4 text-sm font-semibold text-brand underline-offset-4 group-hover:underline">Read the comparison →</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-14">
        <CtaBanner cta="compare-index" title="Prefer Trying Over Reading?" body="Start free and drag your first widgets onto the wall." />
      </div>
    </SitePage>
  );
}
