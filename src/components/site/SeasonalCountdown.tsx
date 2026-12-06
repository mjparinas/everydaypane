"use client";

// Homepage "Try it": the countdowns widget's idea, counted on the visitor's own calendar so it's always current.
import Link from "next/link";
import { useEffect, useState } from "react";

const DAYS = [
  { name: "New Year's Day", month: 0, day: 1, emoji: "🎆", today: "Happy New Year!" },
  { name: "Valentine's Day", month: 1, day: 14, emoji: "💌", today: "Happy Valentine's Day!" },
  { name: "Canada Day", month: 6, day: 1, emoji: "🍁", today: "Happy Canada Day!" },
  { name: "Halloween", month: 9, day: 31, emoji: "🎃", today: "Happy Halloween!" },
  { name: "Christmas", month: 11, day: 25, emoji: "🎄", today: "Merry Christmas!" },
];

const DAY_MS = 86_400_000;

type Upcoming = (typeof DAYS)[number] & { days: number; date: Date };

/** The next few of DAYS from `now`, soonest first; a day that's today counts 0. */
export function upcoming(now: Date, count = 3): Upcoming[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return DAYS.map((d) => {
    let date = new Date(today.getFullYear(), d.month, d.day);
    if (date < today) date = new Date(today.getFullYear() + 1, d.month, d.day);
    return { ...d, date, days: Math.round((date.getTime() - today.getTime()) / DAY_MS) };
  })
    .sort((a, b) => a.days - b.days)
    .slice(0, count);
}

export function SeasonalCountdown() {
  const [list, setList] = useState<Upcoming[] | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setList(upcoming(new Date())), 0);
    return () => window.clearTimeout(t);
  }, []);

  const lead = list?.[0];
  return (
    <div className="card flex h-full flex-col">
      <h3 className="text-lg font-bold">Countdowns</h3>
      <p className="text-sm text-soft">Counted from today, wherever you are.</p>
      <div className="mt-4 min-h-[4.5rem]">
        {lead ? (
          <p className="flex items-center gap-3">
            <span className="text-4xl" aria-hidden>
              {lead.emoji}
            </span>
            <span>
              <span className="block font-display text-3xl font-extrabold tracking-tight">
                {lead.days === 0 ? lead.today : `${lead.days} ${lead.days === 1 ? "Day" : "Days"}`}
              </span>
              <span className="block text-sm text-soft">{lead.days === 0 ? "Today" : `Until ${lead.name}`}</span>
            </span>
          </p>
        ) : null}
      </div>
      <ul className="mt-3 grid gap-2 text-sm">
        {(list ?? []).slice(1).map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3 rounded-xl bg-bg px-3 py-2">
            <span className="flex items-center gap-2 font-semibold">
              <span aria-hidden>{d.emoji}</span>
              {d.name}
            </span>
            <span className="text-soft tabular-nums">
              {d.days} {d.days === 1 ? "day" : "days"}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-4 text-xs text-soft">
        On the wall, add birthdays and anniversaries with a photo each.{" "}
        {lead?.name === "Christmas" ? (
          <Link href="/blog/christmas-countdown-kitchen-wall/" className="font-semibold text-brand hover:underline">
            A Christmas Countdown on the Kitchen Wall →
          </Link>
        ) : null}
      </p>
    </div>
  );
}
