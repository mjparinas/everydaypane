import { describe, expect, it, vi } from "vitest";

import type { ShoppingItem } from "@/lib/display/types";

import {
  cacheKey,
  forgetShoppingCaches,
  PENDING_PREFIX,
  queueAdd,
  queueDone,
  readCache,
  replayPending,
  savedAtLabel,
  withPending,
  writeCache,
  type PendingChange,
} from "./shoppingOffline";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => map.delete(k),
    setItem: (k: string, v: string) => map.set(k, v),
  };
}

const milk: ShoppingItem = { id: "1", text: "Milk", done: false, low: false, category: "dairy" };
const bread: ShoppingItem = { id: "2", text: "Bread", done: false, low: true, category: "bakery" };

describe("shoppingOffline", () => {
  it("reads, writes, isolates by display token, and forgets caches on sign-out", () => {
    const s = memoryStorage();
    s.setItem("unrelated.key", "keep");
    writeCache(s, cacheKey(null), { savedAt: 1000, items: [milk], pending: [] });
    writeCache(s, cacheKey("tok-1"), { savedAt: 2000, items: [bread], pending: [] });

    expect(readCache(s, cacheKey(null))?.items).toEqual([milk]);
    expect(readCache(s, cacheKey("tok-1"))?.items).toEqual([bread]);
    expect(cacheKey("secret-token")).not.toContain("secret-token");
    expect(cacheKey("tok-1")).not.toEqual(cacheKey("tok-2"));

    forgetShoppingCaches(s);
    expect(readCache(s, cacheKey(null))).toBeNull();
    expect(readCache(s, cacheKey("tok-1"))).toBeNull();
    expect(s.getItem("unrelated.key")).toBe("keep");
  });

  it("merges queued ticks and adds on top of the server list", () => {
    let pending: PendingChange[] = [];
    pending = queueDone(pending, "1", true);
    pending = queueDone(pending, "1", false);
    pending = queueDone(pending, "2", true);
    pending = queueAdd(pending, "k1", "Apples", true);
    pending = queueDone(pending, `${PENDING_PREFIX}k1`, true);

    expect(pending).toEqual([
      { kind: "done", id: "1", done: false },
      { kind: "done", id: "2", done: true },
      { kind: "add", key: "k1", text: "Apples", low: true, done: true },
    ]);

    const merged = withPending([milk, bread], pending);
    expect(merged.map((i) => ({ id: i.id, text: i.text, done: i.done, low: i.low, category: i.category }))).toEqual([
      { id: "1", text: "Milk", done: false, low: false, category: "dairy" },
      { id: "2", text: "Bread", done: true, low: true, category: "bakery" },
      { id: `${PENDING_PREFIX}k1`, text: "Apples", done: true, low: true, category: "produce" },
    ]);
  });

  it("replays queued ticks and adds in order and skips already-bought or duplicate adds", async () => {
    const calls: Array<{ path: string; method: string; body: unknown }> = [];
    const send = vi.fn(async (path: string, init: RequestInit) => {
      calls.push({ path, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const pending: PendingChange[] = [
      { kind: "done", id: "1", done: true },
      { kind: "add", key: "a1", text: "Bananas", low: false, done: false },
      { kind: "add", key: "a2", text: "milk", low: false, done: false }, // duplicate of open item
      { kind: "add", key: "a3", text: "Eggs", low: true, done: true }, // ticked off offline, skip
    ];

    const res = await replayPending(pending, send, ["Milk"]);
    expect(res).toEqual({ pending: [], sent: 2, offline: false, failed: 0 });
    expect(calls).toEqual([
      { path: "/api/shopping/1", method: "PATCH", body: { done: true } },
      { path: "/api/shopping/", method: "POST", body: { text: "Bananas" } },
    ]);
  });

  it("keeps remaining changes when the network drops or the server returns 5xx/401, and drops 404s", async () => {
    const pending: PendingChange[] = [
      { kind: "done", id: "missing", done: true },
      { kind: "done", id: "2", done: true },
      { kind: "add", key: "a1", text: "Oats", low: false, done: false },
    ];

    let step = 0;
    const send = vi.fn(async () => {
      step++;
      if (step === 1) return new Response(null, { status: 404 });
      throw new TypeError("Failed to fetch");
    });

    const res = await replayPending(pending, send, []);
    expect(res).toEqual({
      pending: [
        { kind: "done", id: "2", done: true },
        { kind: "add", key: "a1", text: "Oats", low: false, done: false },
      ],
      sent: 0,
      offline: true,
      failed: 1,
    });

    const send500 = vi.fn(async () => new Response(null, { status: 503 }));
    const res500 = await replayPending(res.pending, send500, []);
    expect(res500).toEqual({ pending: res.pending, sent: 0, offline: false, failed: 0 });
  });

  it("formats savedAt as time only today and month/day/time on earlier days", () => {
    const timeZone = "America/Phoenix"; // UTC−7 year-round
    const savedAt = Date.UTC(2026, 11, 3, 21, 10); // 2:10 PM local time
    const sameDay = Date.UTC(2026, 11, 4, 6, 59); // 11:59 PM local time
    const nextDay = Date.UTC(2026, 11, 4, 7, 0); // Midnight local time
    expect(savedAtLabel(savedAt, sameDay, timeZone)).toBe("2:10 PM");
    expect(savedAtLabel(savedAt, nextDay, timeZone)).toBe("Dec 3, 2:10 PM");
  });
});
