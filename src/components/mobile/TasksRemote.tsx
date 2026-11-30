"use client";

import { useEffect, useState } from "react";

type Task = { id: string; title: string; due?: string | null };
type List = { id: string; name: string; tasks: Task[] };
type Feed = {
  google: { connected: boolean; lists: List[] };
  microsoft: { connected: boolean; lists: List[] };
  todoist: { connected: boolean; lists: List[] };
};

export function TasksRemote() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let live = true;
    void fetch("/api/family/tasks/")
      .then(async (r) => {
        if (!r.ok) throw new Error("load");
        return (await r.json()) as Feed;
      })
      .then((body) => {
        if (!live) return;
        setFeed(body);
        setError("");
      })
      .catch(() => {
        if (live) setError("Couldn't load tasks.");
      });
    return () => {
      live = false;
    };
  }, [tick]);

  async function complete(provider: "google" | "microsoft" | "todoist", list: string, task: string) {
    setPending(task);
    const r = await fetch("/api/family/tasks/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider, list, task }),
    });
    setPending(null);
    if (!r.ok) {
      const body = (await r.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "Couldn't tick that off.");
      return;
    }
    setTick((n) => n + 1);
  }

  const blocks: { provider: "google" | "microsoft" | "todoist"; label: string; lists: List[] }[] = feed
    ? [
        { provider: "google", label: "Google Tasks", lists: feed.google.connected ? feed.google.lists : [] },
        { provider: "microsoft", label: "Microsoft To Do", lists: feed.microsoft.connected ? feed.microsoft.lists : [] },
        { provider: "todoist", label: "Todoist", lists: feed.todoist.connected ? feed.todoist.lists : [] },
      ]
    : [];

  const any = blocks.some((b) => b.lists.some((l) => l.tasks.length));

  return (
    <div className="grid gap-4">
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {!feed ? <p className="text-sm text-zinc-500">Loading…</p> : null}
      {feed && !any ? <p className="text-sm text-zinc-500">No open tasks, or tasks aren&apos;t connected in Household Settings.</p> : null}
      {blocks.map((b) =>
        b.lists.map((list) =>
          list.tasks.length ? (
            <section key={`${b.provider}-${list.id}`} className="rounded-2xl bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold">
                {list.name} <span className="font-normal text-zinc-400">· {b.label}</span>
              </h2>
              <ul className="mt-2 grid gap-2">
                {list.tasks.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-2 rounded-lg px-1 py-1 text-left text-sm hover:bg-zinc-50"
                      disabled={pending === t.id}
                      onClick={() => void complete(b.provider, list.id, t.id)}
                    >
                      <span className="mt-0.5 inline-block h-4 w-4 rounded border border-zinc-400" aria-hidden />
                      <span>{t.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        ),
      )}
    </div>
  );
}
