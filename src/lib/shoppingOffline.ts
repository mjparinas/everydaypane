import type { ShoppingItem } from "@/lib/display/types";
import { guessCategory } from "@/lib/shoppingGuess";

// The shopping list in a store with poor signal (2026-12-03, replacing the /m/ notice that promised a cache and a
// sync nothing did). The phone keeps the last list it read from the server, and while it can't reach the server it
// keeps two kinds of change, the ones a parent makes in the aisle: ticking an item off (or back on) and adding one.
// They're sent in order when the connection is back. Low, aisle, remove, clear bought and meals wait for a connection:
// replaying those against a list someone else changed meanwhile is where an offline queue goes wrong.

export type PendingChange =
  /** Set an item that's on the server to bought (or back to open). Idempotent, so a retry is harmless. */
  | { kind: "done"; id: string; done: boolean }
  /** An item added on this phone. `done` when it was ticked off before it was ever sent. */
  | { kind: "add"; key: string; text: string; low: boolean; done: boolean };

export interface ShoppingCache {
  /** When the server last answered with this list (ms). */
  savedAt: number;
  items: ShoppingItem[];
  pending: PendingChange[];
}

/** Ids of items added on this phone and not sent yet start with this, so they never collide with a server id. */
export const PENDING_PREFIX = "pending:";

/** Short hash so localStorage never stores the raw display capability token. */
function tokenHash(token: string): string {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function cacheKey(displayToken: string | null): string {
  // The kitchen edit link and a signed-in phone are different households in principle, so they keep separate copies.
  return displayToken ? `everydaypane.shopping.display.${tokenHash(displayToken)}` : "everydaypane.shopping.session";
}

const KEY_PREFIX = "everydaypane.shopping.";

export function readCache(storage: Pick<Storage, "getItem"> | null, key: string): ShoppingCache | null {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<ShoppingCache>;
    if (typeof v.savedAt !== "number" || !Array.isArray(v.items)) return null;
    return { savedAt: v.savedAt, items: v.items, pending: Array.isArray(v.pending) ? v.pending : [] };
  } catch {
    return null;
  }
}

export function writeCache(storage: Pick<Storage, "setItem"> | null, key: string, cache: ShoppingCache): void {
  try {
    storage?.setItem(key, JSON.stringify(cache));
  } catch {
    // Storage full or blocked: the list still works online, it just isn't kept.
  }
}

/** Signing out forgets every list kept on this phone. */
export function forgetShoppingCaches(storage: Storage | null): void {
  try {
    if (!storage) return;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k?.startsWith(KEY_PREFIX)) keys.push(k);
    }
    for (const k of keys) storage.removeItem(k);
  } catch {
    // Nothing to do.
  }
}

/** Adds a tick to the queue: an item added offline is ticked in place, and a later tick replaces an earlier one. */
export function queueDone(pending: PendingChange[], id: string, done: boolean): PendingChange[] {
  if (id.startsWith(PENDING_PREFIX)) {
    const key = id.slice(PENDING_PREFIX.length);
    return pending.map((p) => (p.kind === "add" && p.key === key ? { ...p, done } : p));
  }
  return [...pending.filter((p) => !(p.kind === "done" && p.id === id)), { kind: "done", id, done }];
}

export function queueAdd(pending: PendingChange[], key: string, text: string, low: boolean): PendingChange[] {
  return [...pending, { kind: "add", key, text, low, done: false }];
}

/** The list as this phone should show it: the server's copy with the changes still waiting on top. */
export function withPending(items: ShoppingItem[], pending: PendingChange[]): ShoppingItem[] {
  const done = new Map<string, boolean>();
  for (const p of pending) if (p.kind === "done") done.set(p.id, p.done);
  const out = items.map((i) => (done.has(i.id) ? { ...i, done: done.get(i.id) ?? i.done } : i));
  for (const p of pending) {
    if (p.kind !== "add") continue;
    out.push({ id: PENDING_PREFIX + p.key, text: p.text, done: p.done, low: p.low, category: guessCategory(p.text) });
  }
  return out;
}

export type ReplayResult = { pending: PendingChange[]; sent: number; offline: boolean; failed: number };

/**
 * Sends waiting changes in order. Stops at the first one the network refuses (the rest stay, in order). A change the
 * server turns down (the item was removed meanwhile, or the text is no longer allowed) is dropped and counted, never
 * retried for ever. An add is skipped when it was ticked off before it was sent (bought already) or when an open item
 * with the same words is already on the list, which also covers an add that reached the server before its answer was
 * lost.
 */
export async function replayPending(
  pending: PendingChange[],
  send: (path: string, init: RequestInit) => Promise<Response>,
  openTexts: string[],
): Promise<ReplayResult> {
  const open = new Set(openTexts.map((t) => t.trim().toLowerCase()));
  const left = [...pending];
  let sent = 0;
  let failed = 0;
  while (left.length) {
    const p = left[0]!;
    let r: Response | null = null;
    try {
      if (p.kind === "add") {
        const words = p.text.trim().toLowerCase();
        if (!p.done && !open.has(words)) {
          r = await send("/api/shopping/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(p.low ? { text: p.text, low: true } : { text: p.text }),
          });
          if (r.ok) open.add(words);
        }
      } else {
        r = await send(`/api/shopping/${encodeURIComponent(p.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ done: p.done }),
        });
      }
    } catch {
      return { pending: left, sent, offline: true, failed };
    }
    // Signed out or the server is struggling: keep the change for the next try.
    if (r && (r.status === 401 || r.status === 403 || r.status === 429 || r.status >= 500)) {
      return { pending: left, sent, offline: false, failed };
    }
    left.shift();
    if (r?.ok) sent++;
    else if (r) failed++;
  }
  return { pending: left, sent, offline: false, failed };
}

/** "2:10 PM" today, "Dec 2, 2:10 PM" before that. */
export function savedAtLabel(savedAt: number, now: number, timeZone?: string): string {
  const day = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone });
  const time = new Date(savedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  if (day(savedAt) === day(now)) return time;
  const date = new Date(savedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone });
  return `${date}, ${time}`;
}
