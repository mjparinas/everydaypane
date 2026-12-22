"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { ASSISTANT_CAN_READ, ASSISTANT_CAN_WRITE, ASSISTANT_NEVER, type AssistantConnection } from "@/lib/assistants";

// AI Assistants (Melvin, 2026-12-21): the address to paste into Claude or ChatGPT, and who has connected what. In
// Household Settings an admin sees the household's connections; on the family page and in the app, your own.

interface Data {
  available: boolean;
  included: boolean;
  url: string;
  admin: boolean;
  connections: AssistantConnection[];
}

const day = (at: number) => new Date(at).toLocaleDateString("en-CA", { month: "short", day: "numeric" });

export function ConnectedAssistants({ upgrade, className = "" }: { upgrade?: ReactNode; className?: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      fetch("/api/assistants/")
        .then(async (r) => {
          if (r.ok) setData((await r.json()) as Data);
        })
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    void load();
    // Coming back from the assistant's own app after connecting.
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load]);

  if (!data?.available) return null;

  async function copy() {
    if (!data) return;
    await navigator.clipboard?.writeText(data.url).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function remove(id: string) {
    setError("");
    const r = await fetch(`/api/assistants/?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) setError("Couldn't disconnect it. Try again.");
    await load();
  }

  return (
    <section
      className={`grid content-start gap-3 rounded-2xl border border-line bg-panel p-4 ${className}`}
      aria-labelledby="assistants-heading"
    >
      <h2 id="assistants-heading" className="text-lg font-bold">
        AI Assistants
      </h2>
      <p className="text-sm text-soft">
        Ask Claude, ChatGPT or another assistant to put a school newsletter&rsquo;s dates on the calendar, plan the week&rsquo;s dinners or
        tell you what&rsquo;s on Saturday.
      </p>
      {!data.included ? (
        <>
          <p className="text-sm">Connecting an assistant is on Household.</p>
          {upgrade}
        </>
      ) : (
        <>
          <div className="grid gap-1">
            <span className="text-sm font-medium">Connector Address</span>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 rounded-lg bg-bg px-3 py-2 text-sm break-all">{data.url}</code>
              <button type="button" className="btn-ghost" onClick={() => void copy()}>
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="text-xs text-soft">
              In your assistant, add a custom connector with this address, then sign in.{" "}
              <Link className="font-semibold text-brand underline-offset-2 hover:underline" href="/blog/connect-ai-assistant/">
                Step by Step
              </Link>
            </p>
          </div>
          <ul className="grid gap-1 text-sm text-soft">
            <li>{ASSISTANT_CAN_READ}</li>
            <li>{ASSISTANT_CAN_WRITE}</li>
            <li>{ASSISTANT_NEVER}</li>
          </ul>
        </>
      )}
      {data.connections.length > 0 && (
        <ul className="grid gap-2" aria-label="Connected assistants">
          {data.connections.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
              <span className="min-w-0">
                <span className="block font-semibold break-words">{c.app}</span>
                <span className="block text-xs text-soft">
                  {c.mine ? "You" : c.person} · {c.canWrite ? "Can add things" : "Read only"} · Connected {day(c.createdAt)} · Last used{" "}
                  {day(c.lastUsedAt)}
                </span>
              </span>
              <button type="button" className="btn-ghost" onClick={() => void remove(c.id)}>
                Disconnect
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
