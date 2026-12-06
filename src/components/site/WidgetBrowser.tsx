"use client";

// Homepage "Widgets, Listed": every widget as a chip; pointing at, focusing or tapping one shows its real sample
// picture (public/features/widgets/) beside the list.
import { useRef, useState } from "react";

export type BrowserWidget = { type: string; name: string; blurb: string; image: string; free: boolean };
export type BrowserGroup = { title: string; items: BrowserWidget[] };

export function WidgetBrowser({ groups, start }: { groups: BrowserGroup[]; start: string }) {
  const all = groups.flatMap((g) => g.items);
  const [active, setActive] = useState(() => all.find((w) => w.type === start) ?? all[0]!);
  const preview = useRef<HTMLElement>(null);

  // On a phone the picture sits above the chips; bring it back into view when a chip far down is tapped.
  const pick = (w: BrowserWidget) => {
    setActive(w);
    const el = preview.current;
    if (!el || window.matchMedia("(min-width: 64rem)").matches) return;
    const box = el.getBoundingClientRect();
    if (box.top < 64 || box.bottom > window.innerHeight) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    }
  };

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
      <div className="grid gap-5">
        {groups.map((g) => (
          <div key={g.title}>
            <h3 className="text-xs font-bold tracking-wide text-soft uppercase">{g.title}</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {g.items.map((w) => {
                const on = w.type === active.type;
                return (
                  <li key={w.type}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onPointerEnter={(e) => e.pointerType === "mouse" && setActive(w)}
                      onFocus={() => setActive(w)}
                      onClick={() => pick(w)}
                      className={`min-h-9 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                        on ? "border-brand bg-brand text-brand-ink" : "border-line bg-panel hover:border-brand/50"
                      }`}
                    >
                      {w.name}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <figure ref={preview} className="card order-first scroll-mt-20 lg:sticky lg:top-24 lg:order-none" aria-live="polite">
        <div className="grid aspect-[3/2] place-items-center overflow-hidden rounded-xl bg-[#0b1220] p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- static widget sample from /public */}
          <img
            key={active.type}
            src={active.image}
            alt={`${active.name} widget, as drawn on the wall`}
            className="max-h-full max-w-full rounded-lg object-contain"
            loading="lazy"
            decoding="async"
          />
        </div>
        <figcaption className="mt-4">
          <span className="flex items-center justify-between gap-3">
            <span className="text-lg font-bold">{active.name}</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${active.free ? "bg-good/15 text-good" : "bg-brand/15 text-brand"}`}
            >
              {active.free ? "Free" : "Household"}
            </span>
          </span>
          <span className="mt-1 block text-sm text-soft">{active.blurb}</span>
        </figcaption>
      </figure>
    </div>
  );
}
