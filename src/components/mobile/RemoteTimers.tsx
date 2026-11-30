"use client";

import { useEffect, useState } from "react";

import { clockText, isDone, timeLeft, type KitchenTimer } from "@/lib/timers";

type Shared = KitchenTimer & { createdBy?: string; updatedAt?: number };

const PRESETS = [
  { label: "Eggs", seconds: 7 * 60 },
  { label: "Pasta", seconds: 10 * 60 },
  { label: "Tea", seconds: 3 * 60 },
  { label: "15 min", seconds: 15 * 60 },
];

export function RemoteTimers() {
  const [timers, setTimers] = useState<Shared[]>([]);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    void fetch("/api/family/timers/")
      .then(async (r) => {
        if (!r.ok) throw new Error("load");
        return (await r.json()) as { timers: Shared[] };
      })
      .then((body) => {
        if (!live) return;
        setTimers(body.timers);
        setError("");
      })
      .catch(() => {
        if (live) setError("Couldn't load timers.");
      });
    return () => {
      live = false;
    };
  }, [tick]);

  useEffect(() => {
    const poll = window.setInterval(() => setTick((n) => n + 1), 5_000);
    const clock = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, []);

  async function start(label: string, seconds: number) {
    const r = await fetch("/api/family/timers/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ label, seconds }),
    });
    if (!r.ok) {
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Couldn't start the timer.");
      return;
    }
    setTick((n) => n + 1);
  }

  async function op(id: string, action: "pause" | "resume" | "add" | "dismiss") {
    await fetch("/api/family/timers/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, op: action }),
    });
    setTick((n) => n + 1);
  }

  return (
    <div className="grid gap-3">
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button key={p.label} type="button" className="btn" onClick={() => void start(p.label, p.seconds)} disabled={timers.length >= 6}>
            {p.label}
          </button>
        ))}
      </div>
      <ul className="grid gap-2">
        {timers.map((t) => {
          const done = isDone(t, now);
          return (
            <li key={t.id} className="flex items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-sm">
              <div>
                <p className="font-semibold">{t.label || "Timer"}</p>
                <p className="text-2xl font-bold tabular-nums">{done ? "Done" : clockText(timeLeft(t, now))}</p>
              </div>
              <div className="flex flex-col gap-1">
                {!done ? (
                  <button type="button" className="btn-ghost text-xs" onClick={() => void op(t.id, t.endsAt === null ? "resume" : "pause")}>
                    {t.endsAt === null ? "Resume" : "Pause"}
                  </button>
                ) : null}
                {!done ? (
                  <button type="button" className="btn-ghost text-xs" onClick={() => void op(t.id, "add")}>
                    +1 min
                  </button>
                ) : null}
                <button type="button" className="btn-ghost text-xs" onClick={() => void op(t.id, "dismiss")}>
                  Clear
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {!timers.length ? <p className="text-sm text-zinc-500">Start a timer here and every wall will ring when it&apos;s done.</p> : null}
    </div>
  );
}
