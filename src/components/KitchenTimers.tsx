"use client";

import { useEffect, useState } from "react";

import { haptic } from "@/lib/haptics";
import { clockText, isDone, timeLeft, type KitchenTimer } from "@/lib/timers";

// Shared kitchen timers from the phone (Melvin, 2026-11-29: the phone is the wall's remote). Started here, they ring on
// every wall (`/api/family/timers/`, `/api/display/timers/`). Moved into the app's More tab on 2026-12-03 when the
// separate /m/ remote was folded into /app/.

type Shared = KitchenTimer & { createdBy?: string; updatedAt?: number };

const MAX_TIMERS = 6;

const PRESETS = [
  { label: "Tea", seconds: 3 * 60 },
  { label: "Eggs", seconds: 7 * 60 },
  { label: "Pasta", seconds: 10 * 60 },
  { label: "15 Min", seconds: 15 * 60 },
];

async function post(body: object): Promise<Response | null> {
  return fetch("/api/family/timers/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
}

export function KitchenTimers() {
  const [timers, setTimers] = useState<Shared[] | null>(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [pending, setPending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [tick, setTick] = useState(0);
  const [confirm, setConfirm] = useState("");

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
        setLoadError(false);
      })
      .catch(() => {
        if (live) setLoadError(true);
      });
    return () => {
      live = false;
    };
  }, [tick]);

  useEffect(() => {
    // Another phone or the wall can start or clear a timer, so read again every few seconds while the page is visible.
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") setTick((n) => n + 1);
    }, 5_000);
    const clock = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, []);

  async function start(label: string, seconds: number) {
    setError("");
    setConfirm("");
    setPending(true);
    const r = await post({ label, seconds });
    setPending(false);
    if (!r?.ok) {
      const body = r ? ((await r.json().catch(() => ({}))) as { error?: string }) : {};
      setError(body.error ?? "Couldn't start the timer. Try again.");
      return;
    }
    // Close the loop: the wall picks it up on the next poll (Melvin, 2026-12-05).
    setConfirm(`${label} is on the wall`);
    haptic("success");
    setTick((n) => n + 1);
  }

  async function op(id: string, action: "pause" | "resume" | "add" | "dismiss") {
    setError("");
    setPending(true);
    const r = await post({ id, op: action });
    setPending(false);
    if (!r?.ok) setError("Couldn't change the timer. Try again.");
    setTick((n) => n + 1);
  }

  const list = timers ?? [];
  const full = list.length >= MAX_TIMERS;

  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-4 gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            className="btn min-h-11 px-2"
            disabled={full || pending || !timers}
            onClick={() => void start(p.label, p.seconds)}
          >
            {p.label}
          </button>
        ))}
      </div>
      {full && <p className="text-sm text-soft">Clear one of the six timers to start another.</p>}
      {loadError && (
        <p className="text-sm text-bad" role="status">
          Couldn’t load the timers. Check your connection.
        </p>
      )}
      {error && (
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
      )}
      {confirm && !error && (
        <p className="text-sm font-semibold text-good" role="status">
          {confirm}
        </p>
      )}
      {list.length > 0 ? (
        <ul className="grid gap-2">
          {list.map((t) => {
            const done = isDone(t, now);
            const paused = t.endsAt === null;
            return (
              <li
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl border border-line bg-panel p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-soft">{t.label || "Timer"}</p>
                  <p className={`text-3xl font-bold tabular-nums ${done ? "text-bad" : ""}`}>
                    {done ? "Done" : clockText(timeLeft(t, now))}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!done && (
                    <>
                      <button
                        type="button"
                        className="btn-ghost min-h-11 px-3 text-sm"
                        disabled={pending}
                        onClick={() => void op(t.id, paused ? "resume" : "pause")}
                      >
                        {paused ? "Resume" : "Pause"}
                      </button>
                      <button
                        type="button"
                        className="btn-ghost min-h-11 px-3 text-sm"
                        disabled={pending}
                        onClick={() => void op(t.id, "add")}
                      >
                        +1 Min
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn-ghost min-h-11 px-3 text-sm"
                    disabled={pending}
                    onClick={() => void op(t.id, "dismiss")}
                  >
                    {done ? "Stop" : "Clear"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        !loadError && (
          <p className="text-sm text-soft" role="status">
            {timers ? "Start one here to set a timer on the wall." : "Loading timers…"}
          </p>
        )
      )}
    </div>
  );
}
