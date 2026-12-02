import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { CtaBanner, Eyebrow, SitePage } from "@/components/site/SiteChrome";
import { FEATURE_BEHAVIOURS, FEATURE_WIDGET_GROUPS } from "@/lib/marketingFeatures";
import { pageMeta } from "@/lib/pageMeta";
import { isFreeWidgetType } from "@/lib/plans";
import { SIGNUP_PATH } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "Features",
  description:
    "Every Everydaypane widget and display behaviour: calendars, photos, chores, meals, TransLink, Home Assistant, BC alerts and more.",
  path: "/features/",
});

function HeroWallScreens() {
  return (
    <div
      className="site-rise relative mx-auto w-full max-w-[540px] lg:max-w-none"
      style={{ animationDelay: "80ms" }}
      role="img"
      aria-label="Everydaypane wall displays showing Family Hub chores and meals, Commute Dash transit times, and the Photo Frame screen saver"
    >
      <div className="relative px-2 pt-[17%] pb-1 sm:px-3">
        {/* Back-left pane: Commute Dash */}
        <div className="pointer-events-none absolute top-0 left-1.5 w-[64%] origin-bottom-left -rotate-3 opacity-92 sm:left-2">
          <div className="rounded-[1rem] border border-line/80 bg-[#0b1220] p-1.5 shadow-[0_20px_44px_-22px_rgb(15_23_42/0.5)] ring-1 ring-white/5 sm:rounded-[1.15rem] sm:p-2">
            <Image
              src="/templates/commute-dash.png"
              alt=""
              width={1280}
              height={720}
              priority
              sizes="(min-width: 1024px) 380px, 60vw"
              className="block h-auto w-full rounded-[0.55rem] bg-[#111827]"
            />
          </div>
        </div>
        {/* Back-right pane: Photo Frame */}
        <div className="pointer-events-none absolute top-0.5 right-1.5 w-[64%] origin-bottom-right rotate-3 opacity-92 sm:right-2">
          <div className="rounded-[1rem] border border-line/80 bg-[#0b1220] p-1.5 shadow-[0_20px_44px_-22px_rgb(15_23_42/0.5)] ring-1 ring-white/5 sm:rounded-[1.15rem] sm:p-2">
            <Image
              src="/templates/photo-frame.png"
              alt=""
              width={1280}
              height={720}
              priority
              sizes="(min-width: 1024px) 380px, 60vw"
              className="block h-auto w-full rounded-[0.55rem] bg-[#111827]"
            />
          </div>
        </div>
        {/* Center foreground pane: Family Hub */}
        <div className="relative z-10 mx-auto w-[90%]">
          <div className="pane-bezel">
            <div className="pane-chrome" aria-hidden>
              <span />
              <span />
              <span />
            </div>
            <Image
              src="/templates/family-hub.png"
              alt=""
              width={1280}
              height={720}
              priority
              sizes="(min-width: 1024px) 540px, 90vw"
              className="pane-shot"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FeaturesPage() {
  const allWidgets = FEATURE_WIDGET_GROUPS.flatMap((g) => g.items);
  const freeWidgetCount = allWidgets.filter((item) => isFreeWidgetType(item.type)).length;
  const householdWidgetCount = allWidgets.length - freeWidgetCount;

  const breakdown = [
    { count: freeWidgetCount, label: "Free widgets", dotClass: "bg-good" },
    { count: householdWidgetCount, label: "Household widgets", dotClass: "bg-brand" },
    { count: FEATURE_BEHAVIOURS.length, label: "Display behaviours", dotClass: "bg-sun" },
  ];

  return (
    <SitePage wide>
      <section className="relative overflow-x-clip pb-12 lg:pb-14">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 -top-12 h-[420px] bg-[radial-gradient(ellipse_52%_60%_at_72%_48%,color-mix(in_oklab,var(--color-brand)_12%,transparent),transparent_72%)]"
        />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.02fr_1.12fr] lg:gap-12">
          <div className="site-rise">
            <Eyebrow>Features</Eyebrow>
            <h1 className="mt-3 font-display text-4xl leading-[1.06] font-extrabold tracking-tight text-balance sm:text-5xl">
              Everything on the Pane
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-soft">
              Free includes {freeWidgetCount} essential widgets on two displays (one view).{" "}
              <Link href="/pricing/" className="font-semibold text-brand hover:underline">
                Household
              </Link>{" "}
              unlocks all {allWidgets.length} widgets and every display behaviour. Samples below are real wall widgets drawn from the
              starter templates.
            </p>
            <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-soft tabular-nums">
              {breakdown.map((b) => (
                <li key={b.label} className="inline-flex items-center gap-2">
                  <span aria-hidden className={`size-2 rounded-full ${b.dotClass}`} />
                  <span className="font-semibold text-ink">{b.count}</span>
                  <span>{b.label}</span>
                </li>
              ))}
            </ul>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={SIGNUP_PATH}
                data-cta="features-hero"
                className="btn-primary min-h-12 rounded-2xl px-6 text-base shadow-[0_12px_32px_-12px_rgb(59_91_219/0.65)]"
              >
                Start Your Free Trial
              </Link>
              <a
                href="#display-behaviour"
                className="inline-flex min-h-12 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-soft transition-colors hover:text-ink"
              >
                <span>Display Behaviour</span>
                <svg
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="M8 3.5v9M4 8.5l4 4 4-4" />
                </svg>
              </a>
            </div>
          </div>

          <HeroWallScreens />
        </div>
      </section>
      <div className="space-y-14 border-t border-line/70 pt-12">
        {FEATURE_WIDGET_GROUPS.map((g) => (
          <section key={g.title}>
            <h2 className="font-display text-2xl font-extrabold tracking-tight">{g.title}</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.items.map((item) => (
                <li key={item.type} className="card overflow-hidden p-0">
                  <div className="relative aspect-[16/10] border-b border-line bg-[#0b1220]">
                    <Image
                      src={item.image}
                      alt={`Sample of the ${item.name} widget`}
                      fill
                      className="object-contain object-center p-2"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-bold">{item.name}</h3>
                    <p className="mt-1 text-sm text-soft">{item.blurb}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <section id="display-behaviour" className="scroll-mt-24">
          <h2 className="font-display text-2xl font-extrabold tracking-tight">Display Behaviour</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {FEATURE_BEHAVIOURS.map((item) => (
              <li key={item.name} className={item.image ? `card overflow-hidden p-0 ${item.wide ? "sm:col-span-2" : ""}` : "card"}>
                {item.image ? (
                  <>
                    {item.wide ? (
                      <Image
                        src={item.image}
                        alt={`${item.name} on the wall`}
                        width={item.width}
                        height={item.height}
                        className="block h-auto w-full border-b border-line bg-[#0b1220]"
                        sizes="(max-width: 640px) 100vw, 66vw"
                      />
                    ) : (
                      <div className="relative aspect-[2/1] border-b border-line bg-[#0b1220]">
                        <Image
                          src={item.image}
                          alt={`${item.name} on the wall`}
                          fill
                          className="object-contain object-center"
                          sizes="(max-width: 640px) 100vw, 33vw"
                        />
                      </div>
                    )}
                    <div className="p-4">
                      <h3 className="font-bold">{item.name}</h3>
                      <p className="mt-1 text-sm text-soft">{item.blurb}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <h3 className="font-bold">{item.name}</h3>
                    <p className="mt-1 text-sm text-soft">{item.blurb}</p>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="mt-14">
        <CtaBanner
          cta="features-end"
          title="Build Your First View"
          body="Drag widgets onto a 12×8 grid from your phone in a few minutes."
        />
      </div>
    </SitePage>
  );
}
