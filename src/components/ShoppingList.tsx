"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";

import { familyAuthError, useFamilyAuth, useFamilyFetch } from "@/components/FamilyAuth";
import type { ShoppingData, ShoppingItem } from "@/lib/display/types";
import { haptic } from "@/lib/haptics";
import { groupByCategory, SHOPPING_CATEGORIES, SHOPPING_CATEGORY_LABELS, type ShoppingCategory } from "@/lib/shopping";
import { guessCategory } from "@/lib/shoppingGuess";
import {
  cacheKey,
  PENDING_PREFIX,
  queueAdd,
  queueDone,
  readCache,
  replayPending,
  savedAtLabel,
  withPending,
  writeCache,
  type PendingChange,
} from "@/lib/shoppingOffline";

import { ShoppingListSkeleton } from "./Skeleton";

// The family shopping list (Melvin, 2026-11-22), for phones: add an item, tick it off, remove it, clear what's
// bought, or pull in this week's meals. Displays show it within a minute. Used by /app/, /family/, the admin Shopping
// tab, and `/d/<token>/edit/`. Open items are grouped by aisle; each can move aisle or be marked running low (Melvin,
// 2026-11-26). Keeps the last good list in localStorage so a parent in a store with poor signal can still see it,
// tick items off and add items; queued changes replay in order when the connection returns (2026-12-03).

function getStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function makePendingKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ShoppingList() {
  const familyFetch = useFamilyFetch();
  const { displayToken } = useFamilyAuth();
  const viaDisplay = Boolean(displayToken);
  const key = cacheKey(displayToken);

  const [baseItems, setBaseItems] = useState<ShoppingItem[] | null>(null);
  const [pending, setPending] = useState<PendingChange[]>([]);
  const [savedAtText, setSavedAtText] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [text, setText] = useState("");
  const [low, setLow] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  // After the last open item is ticked, keep the wall's "All Bought" wording instead of the cold empty list
  // (Melvin, 2026-12-05: shopping emptied on a phone). Cleared when something new is added.
  const [allBought, setAllBought] = useState(false);

  const baseRef = useRef<ShoppingItem[] | null>(null);
  const pendingRef = useRef<PendingChange[]>([]);
  const savedAtRef = useRef<number | null>(null);
  const syncingRef = useRef(false);
  const syncAgainRef = useRef(false);
  const fetchRef = useRef(familyFetch);

  useEffect(() => {
    fetchRef.current = familyFetch;
  }, [familyFetch]);

  const commit = useCallback(
    (nextBase: ShoppingItem[], nextPending: PendingChange[], nextSavedAt: number) => {
      baseRef.current = nextBase;
      pendingRef.current = nextPending;
      savedAtRef.current = nextSavedAt;
      setBaseItems(nextBase);
      setPending(nextPending);
      setSavedAtText(savedAtLabel(nextSavedAt, Date.now()));
      writeCache(getStorage(), key, { savedAt: nextSavedAt, items: nextBase, pending: nextPending });
    },
    [key],
  );

  /** Pending queued while a sync was replaying older ones — keep them so ticks/adds aren't wiped. */
  function mergePending(replayed: PendingChange[], started: PendingChange[]): PendingChange[] {
    const startedKeys = new Set(started.map((p) => (p.kind === "add" ? `add:${p.key}` : `done:${p.id}:${p.done}`)));
    const arrived = pendingRef.current.filter((p) => !startedKeys.has(p.kind === "add" ? `add:${p.key}` : `done:${p.id}:${p.done}`));
    return [...replayed, ...arrived];
  }

  async function errorOf(r: Response, fallback: string): Promise<string> {
    if (r.status === 401) return familyAuthError(401, viaDisplay, fallback);
    const body = (await r.json().catch(() => null)) as { error?: unknown } | null;
    return typeof body?.error === "string" ? body.error : fallback;
  }

  const sync = useCallback(
    async (opts?: { reset?: boolean }) => {
      if (syncingRef.current) {
        syncAgainRef.current = true;
        return;
      }
      syncingRef.current = true;
      const send = fetchRef.current;

      if (opts?.reset) {
        baseRef.current = null;
        pendingRef.current = [];
        savedAtRef.current = null;
      }

      try {
        do {
          syncAgainRef.current = false;
          const cached = readCache(getStorage(), key);

          const applyOfflineFallback = () => {
            const fallbackBase = baseRef.current ?? cached?.items ?? null;
            const fallbackPending = baseRef.current ? pendingRef.current : (cached?.pending ?? []);
            const fallbackSavedAt = savedAtRef.current ?? cached?.savedAt ?? null;
            setOffline(true);
            if (fallbackBase && fallbackSavedAt !== null) {
              baseRef.current = fallbackBase;
              pendingRef.current = fallbackPending;
              savedAtRef.current = fallbackSavedAt;
              setBaseItems(fallbackBase);
              setPending(fallbackPending);
              setSavedAtText(savedAtLabel(fallbackSavedAt, Date.now()));
              setError("");
            } else {
              setBaseItems(null);
              setPending([]);
              setSavedAtText(null);
              setError("No connection.");
            }
          };

          if (cached && typeof navigator !== "undefined" && !navigator.onLine) {
            applyOfflineFallback();
            continue;
          }

          let r: Response;
          try {
            r = await send("/api/shopping/");
          } catch {
            applyOfflineFallback();
            continue;
          }

          if (!r.ok) {
            if (r.status >= 500 && (baseRef.current || cached)) {
              applyOfflineFallback();
              continue;
            }
            setError(familyAuthError(r.status, viaDisplay, "Couldn't load the list."));
            continue;
          }

          let serverItems = ((await r.json()) as ShoppingData).items;
          const currentPending = pendingRef.current.length ? pendingRef.current : (cached?.pending ?? []);

          if (currentPending.length > 0) {
            const openTexts = serverItems.filter((i) => !i.done).map((i) => i.text);
            const replay = await replayPending(currentPending, send, openTexts);
            if (replay.offline) {
              commit(serverItems, mergePending(replay.pending, currentPending), Date.now());
              setOffline(true);
              setError("");
              continue;
            }
            if (replay.sent > 0) {
              try {
                const refreshed = await send("/api/shopping/");
                if (refreshed.ok) serverItems = ((await refreshed.json()) as ShoppingData).items;
              } catch {
                commit(serverItems, mergePending(replay.pending, currentPending), Date.now());
                setOffline(true);
                setError("");
                continue;
              }
            }
            commit(serverItems, mergePending(replay.pending, currentPending), Date.now());
            setOffline(false);
            setError("");
            if (replay.failed > 0) {
              setNote(
                replay.failed === 1 ? "1 offline change couldn't be synced." : `${replay.failed} offline changes couldn't be synced.`,
              );
            }
            continue;
          }

          commit(serverItems, mergePending([], []), Date.now());
          setOffline(false);
          setError("");
        } while (syncAgainRef.current);
      } finally {
        syncingRef.current = false;
      }
    },
    [commit, key, viaDisplay],
  );

  useEffect(() => {
    const start = Promise.resolve().then(() => sync({ reset: true }));
    void start;

    const onOnline = () => void sync();
    const onOffline = () => {
      if (baseRef.current) {
        if (savedAtRef.current !== null) setSavedAtText(savedAtLabel(savedAtRef.current, Date.now()));
        setOffline(true);
      }
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [key, sync]);

  function queueOfflineAdd(nextText: string, nextLow: boolean) {
    const nextPending = queueAdd(pendingRef.current, makePendingKey(), nextText, nextLow);
    commit(baseRef.current ?? [], nextPending, savedAtRef.current ?? Date.now());
    setOffline(true);
    setText("");
    setLow(false);
    setError("");
  }

  function queueOfflineDone(id: string, done: boolean) {
    const nextPending = queueDone(pendingRef.current, id, done);
    commit(baseRef.current ?? [], nextPending, savedAtRef.current ?? Date.now());
    setError("");
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const next = text.trim();
    if (!next) return;
    setNote("");
    setAllBought(false);
    if (offline || (typeof navigator !== "undefined" && !navigator.onLine)) {
      queueOfflineAdd(next, low);
      return;
    }
    setBusy(true);
    try {
      const r = await familyFetch("/api/shopping/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(low ? { text: next, low: true } : { text: next }),
      });
      if (!r.ok) return setError(await errorOf(r, "Couldn't add that."));
      setText("");
      setLow(false);
      await sync();
    } catch {
      queueOfflineAdd(next, low);
    } finally {
      setBusy(false);
    }
  }

  async function toggle(item: ShoppingItem) {
    setNote("");
    const nextDone = !item.done;
    const openBefore = (baseRef.current ?? []).filter((i) => !i.done).length;
    const finishing = nextDone && openBefore === 1 && !item.done;
    if (item.id.startsWith(PENDING_PREFIX)) {
      queueOfflineDone(item.id, nextDone);
      if (finishing) {
        setAllBought(true);
        haptic("success");
      } else if (nextDone) haptic("light");
      return;
    }
    if (offline || (typeof navigator !== "undefined" && !navigator.onLine)) {
      queueOfflineDone(item.id, nextDone);
      setOffline(true);
      if (finishing) {
        setAllBought(true);
        haptic("success");
      } else if (nextDone) haptic("light");
      return;
    }
    setBusy(true);
    try {
      const r = await familyFetch(`/api/shopping/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: nextDone }),
      });
      if (!r.ok) return setError(await errorOf(r, "Couldn't update that."));
      if (finishing) {
        setAllBought(true);
        haptic("success");
      } else if (nextDone) haptic("light");
      else setAllBought(false);
      await sync();
    } catch {
      queueOfflineDone(item.id, nextDone);
      setOffline(true);
      if (finishing) {
        setAllBought(true);
        haptic("success");
      } else if (nextDone) haptic("light");
    } finally {
      setBusy(false);
    }
  }

  async function patch(item: ShoppingItem, change: { done?: boolean; low?: boolean; category?: ShoppingCategory }) {
    if (offline || item.id.startsWith(PENDING_PREFIX)) return;
    setBusy(true);
    setNote("");
    try {
      const r = await familyFetch(`/api/shopping/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      if (!r.ok) return setError(await errorOf(r, "Couldn't update that."));
      await sync();
    } catch {
      setOffline(true);
      setError("No connection. That change wasn't saved.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: ShoppingItem) {
    if (offline || item.id.startsWith(PENDING_PREFIX)) return;
    setBusy(true);
    setNote("");
    try {
      const r = await familyFetch(`/api/shopping/${encodeURIComponent(item.id)}`, { method: "DELETE" });
      if (!r.ok) return setError(await errorOf(r, "Couldn't remove that."));
      await sync();
    } catch {
      setOffline(true);
      setError("No connection. That item is still on the list.");
    } finally {
      setBusy(false);
    }
  }

  async function clearBought() {
    if (offline) return;
    setBusy(true);
    setNote("");
    try {
      const r = await familyFetch("/api/shopping/?done=1", { method: "DELETE" });
      if (!r.ok) return setError(await errorOf(r, "Couldn't clear bought items."));
      await sync();
    } catch {
      setOffline(true);
      setError("No connection. Bought items are still on the list.");
    } finally {
      setBusy(false);
    }
  }

  async function fromMeals() {
    if (offline) return;
    setBusy(true);
    setNote("");
    try {
      const r = await familyFetch("/api/shopping/from-meals/", { method: "POST" });
      if (!r.ok) return setError(await errorOf(r, "Couldn't add meals."));
      const body = (await r.json()) as { added?: number };
      const added = body.added ?? 0;
      setNote(
        added === 0
          ? "Nothing new. Those meals are already on the list."
          : added === 1
            ? "Added 1 item from this week's meals."
            : `Added ${added} items from this week's meals.`,
      );
      await sync();
    } catch {
      setOffline(true);
      setError("No connection. Meals weren't added.");
    } finally {
      setBusy(false);
    }
  }

  if (!baseItems) return error ? <p className="text-sm text-bad">{error}</p> : <ShoppingListSkeleton />;
  const items = withPending(baseItems, pending);
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);

  return (
    <div className="grid gap-3">
      {offline && savedAtText !== null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p>
            Offline · showing the list from {savedAtText}.{" "}
            {pending.length > 0
              ? pending.length === 1
                ? "1 change waiting to sync."
                : `${pending.length} changes waiting to sync.`
              : "Ticks and new items will sync when you're back."}
          </p>
          <button type="button" className="font-semibold underline" disabled={busy} onClick={() => void sync()}>
            Try Again
          </button>
        </div>
      )}
      {!offline && pending.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <p>{pending.length === 1 ? "1 change waiting to sync." : `${pending.length} changes waiting to sync.`}</p>
          <button type="button" className="font-semibold underline" disabled={busy} onClick={() => void sync()}>
            Sync Now
          </button>
        </div>
      )}
      <form className="flex gap-2" onSubmit={(e) => void add(e)}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">New item</span>
          <input
            className="field"
            value={text}
            maxLength={80}
            placeholder="Milk, bread, apples"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <button
          type="button"
          className={low ? "btn-ghost border-amber-400 bg-amber-100 text-amber-900" : "btn-ghost"}
          aria-pressed={low}
          title="Still Some Left, Pick It Up if You're There"
          onClick={() => setLow((v) => !v)}
        >
          Low
        </button>
        <button className="btn-primary" disabled={busy || !text.trim()}>
          Add
        </button>
      </form>
      {text.trim() && (
        <p className="-mt-1 text-xs text-soft">Goes under {SHOPPING_CATEGORY_LABELS[guessCategory(text)]}. You can move it after.</p>
      )}
      {error && (
        <p className="text-sm text-bad" role="alert">
          {error}
        </p>
      )}
      {note && <p className="text-sm text-soft">{note}</p>}
      {items.length === 0 ? (
        allBought ? (
          <p className="text-sm font-semibold text-good" role="status">
            All Bought
          </p>
        ) : (
          <p className="text-sm text-soft">Nothing on the list yet.</p>
        )
      ) : (
        <div className="grid gap-3">
          {open.length === 0 && (
            <p className="text-sm font-semibold text-good" role="status">
              All Bought
            </p>
          )}
          {groupByCategory(open).map((g) => (
            <section key={g.category} aria-label={SHOPPING_CATEGORY_LABELS[g.category]}>
              <h3 className="text-xs font-bold tracking-wide text-soft uppercase">{SHOPPING_CATEGORY_LABELS[g.category]}</h3>
              <ul className="grid">
                {g.items.map((item) => (
                  <Row key={item.id} item={item} busy={busy} offline={offline} onToggle={toggle} onPatch={patch} onRemove={remove} />
                ))}
              </ul>
            </section>
          ))}
          {done.length > 0 && (
            <section aria-label="Bought">
              <h3 className="text-xs font-bold tracking-wide text-soft uppercase">Bought</h3>
              <ul className="grid">
                {done.map((item) => (
                  <Row key={item.id} item={item} busy={busy} offline={offline} onToggle={toggle} onPatch={patch} onRemove={remove} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost" disabled={busy || offline} onClick={() => void fromMeals()}>
          Add from This Week&apos;s Meals
        </button>
        {done.length > 0 && (
          <button type="button" className="btn-ghost" disabled={busy || offline} onClick={() => void clearBought()}>
            Clear Bought
          </button>
        )}
      </div>
    </div>
  );
}

function Row({
  item,
  busy,
  offline,
  onToggle,
  onPatch,
  onRemove,
}: {
  item: ShoppingItem;
  busy: boolean;
  offline: boolean;
  onToggle: (item: ShoppingItem) => Promise<void>;
  onPatch: (item: ShoppingItem, change: { low?: boolean; category?: ShoppingCategory }) => Promise<void>;
  onRemove: (item: ShoppingItem) => Promise<void>;
}) {
  // Each open item used to carry Low, an aisle menu and Remove all the time, three controls a row (Melvin,
  // 2026-11-28: the family page felt busy). Now a row is the tick and the name, with "low" as a tag, and Edit opens
  // those three under it. Bought items keep only Remove.
  const [editing, setEditing] = useState(false);
  const panel = useId();
  const isPending = item.id.startsWith(PENDING_PREFIX);
  const canEdit = !offline && !isPending;
  const showEditPanel = editing && !item.done && canEdit;

  return (
    <li className="grid">
      <div className="flex items-center gap-2">
        <label className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1">
          <input
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-brand"
            checked={item.done}
            disabled={busy}
            aria-label={item.done ? `Put ${item.text} back on the list` : `Mark ${item.text} bought`}
            onChange={() => void onToggle(item)}
          />
          <span className={item.done ? "min-w-0 break-words text-soft line-through" : "min-w-0 break-words"}>{item.text}</span>
          {item.low && !item.done ? (
            <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">Low</span>
          ) : null}
        </label>
        {item.done ? (
          <button
            type="button"
            className="min-h-11 shrink-0 px-2 text-sm font-semibold text-soft hover:text-ink disabled:opacity-40"
            disabled={busy || !canEdit}
            aria-label={`Remove ${item.text}`}
            onClick={() => void onRemove(item)}
          >
            Remove
          </button>
        ) : (
          <button
            type="button"
            className={`min-h-11 shrink-0 px-2 text-sm font-semibold disabled:opacity-40 ${showEditPanel ? "text-brand" : "text-soft hover:text-ink"}`}
            disabled={busy || !canEdit}
            aria-expanded={showEditPanel}
            aria-controls={panel}
            aria-label={`Edit ${item.text}`}
            onClick={() => setEditing((v) => !v)}
          >
            {showEditPanel ? "Done" : "Edit"}
          </button>
        )}
      </div>
      {showEditPanel ? (
        <div id={panel} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 pb-2 pl-8">
          <button
            type="button"
            className={item.low ? "btn-ghost border-amber-400 bg-amber-100 px-3 text-amber-900" : "btn-ghost px-3"}
            disabled={busy}
            aria-pressed={item.low}
            aria-label={item.low ? `${item.text}: running low. Tap if it's run out` : `Mark ${item.text} running low`}
            onClick={() => void onPatch(item, { low: !item.low })}
          >
            Low
          </button>
          <label className="min-w-0">
            <span className="sr-only">Aisle for {item.text}</span>
            <select
              className="field"
              value={item.category}
              disabled={busy}
              onChange={(e) => void onPatch(item, { category: e.target.value as ShoppingCategory })}
            >
              {SHOPPING_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {SHOPPING_CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn-ghost px-3"
            disabled={busy}
            aria-label={`Remove ${item.text}`}
            onClick={() => void onRemove(item)}
          >
            Remove
          </button>
        </div>
      ) : null}
    </li>
  );
}
