"use client";

// Homepage "Try it": a one-kid chore chart. A tap ticks a chore and adds its star, a second tap takes it back, and
// finishing the day fills the ring. Nothing is saved.
import { useState } from "react";

const CHORES = [
  { id: "bed", name: "Make Your Bed", period: "Morning", stars: 1 },
  { id: "dog", name: "Feed Biscuit", period: "Afternoon", stars: 1 },
  { id: "bag", name: "Pack Your Backpack", period: "Evening", stars: 2 },
];

const WEEK_STARS = 9;
const GOAL = 15;
const SPARKS = [0, 60, 120, 180, 240, 300];

export function ChoreDemo() {
  const [done, setDone] = useState<string[]>([]);
  const [burst, setBurst] = useState<{ id: string; n: number } | null>(null);

  const toggle = (id: string) => {
    const on = !done.includes(id);
    setDone((d) => (on ? [...d, id] : d.filter((x) => x !== id)));
    setBurst(on ? { id, n: (burst?.n ?? 0) + 1 } : null);
  };

  const stars = WEEK_STARS + CHORES.filter((c) => done.includes(c.id)).reduce((s, c) => s + c.stars, 0);
  const share = done.length / CHORES.length;
  const all = done.length === CHORES.length;
  const r = 22;
  const circ = 2 * Math.PI * r;

  return (
    <div className="card flex h-full flex-col">
      <div className="flex items-center gap-3">
        <div className="relative h-14 w-14 shrink-0">
          <svg viewBox="0 0 52 52" className="h-full w-full -rotate-90" aria-hidden>
            <circle cx="26" cy="26" r={r} fill="none" strokeWidth="5" className="stroke-line" />
            <circle
              cx="26"
              cy="26"
              r={r}
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              className="stroke-good transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - share)}
            />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-sm font-extrabold">SM</span>
          {all && burst
            ? SPARKS.map((a) => (
                <span
                  key={`${burst.n}-${a}`}
                  aria-hidden
                  className="demo-sparkle absolute top-1/2 left-1/2 -mt-1 -ml-1 h-2 w-2 rounded-full bg-sun"
                  style={{ ["--a" as string]: `${a}deg` }}
                />
              ))
            : null}
        </div>
        <div className="min-w-0">
          <h3 className="text-lg font-bold">Sam&rsquo;s Chores</h3>
          <p className="text-sm text-soft" aria-live="polite">
            {all ? "All done today. Nice work, Sam!" : `${done.length} of ${CHORES.length} done today`}
          </p>
        </div>
      </div>

      <ul className="mt-4 grid gap-2">
        {CHORES.map((c) => {
          const on = done.includes(c.id);
          return (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(c.id)}
                className={`relative flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 text-left transition-colors active:scale-[0.99] ${
                  on ? "border-good/40 bg-good/10" : "border-line bg-bg hover:border-brand/40"
                }`}
              >
                <span
                  aria-hidden
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-xs font-black transition-colors ${
                    on ? "border-good bg-good text-white" : "border-soft/50"
                  }`}
                >
                  {on ? "✓" : ""}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-semibold ${on ? "text-soft line-through decoration-2" : ""}`}>{c.name}</span>
                  <span className="block text-xs text-soft">{c.period}</span>
                </span>
                <span className="text-sm font-bold text-sun" aria-label={`${c.stars} ${c.stars === 1 ? "star" : "stars"}`}>
                  {"★".repeat(c.stars)}
                </span>
                {on && burst?.id === c.id ? (
                  <span key={burst.n} aria-hidden className="demo-star absolute right-3 font-black text-sun">
                    +{c.stars} ★
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto pt-4">
        <div className="flex justify-between text-sm">
          <span className="font-semibold">Stars This Week</span>
          <span className="font-bold text-sun tabular-nums">
            ★ {stars} / {GOAL}
          </span>
        </div>
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
          <div
            className="h-full origin-left rounded-full bg-sun transition-transform duration-500 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${Math.min(1, stars / GOAL)})` }}
          />
        </div>
        <p className="mt-2 text-xs text-soft">Tap a chore to tick it off, and tap again to take it back.</p>
      </div>
    </div>
  );
}
