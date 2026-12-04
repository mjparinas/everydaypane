// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FamilyAuthProvider } from "@/components/FamilyAuth";
import { ShoppingList } from "@/components/ShoppingList";
import type { ShoppingItem } from "@/lib/display/types";
import { cacheKey, readCache } from "@/lib/shoppingOffline";

const initialItems: ShoppingItem[] = [
  { id: "1", text: "Milk", done: false, low: false, category: "dairy" },
  { id: "2", text: "Bread", done: false, low: true, category: "bakery" },
];

describe("ShoppingList offline cache and queue", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the cached list when offline, queues ticks and adds, and replays them when back online", async () => {
    let serverItems: ShoppingItem[] = [...initialItems];
    let networkDown = false;
    const calls: Array<{ url: string; method: string; body: unknown }> = [];

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      if (networkDown) throw new TypeError("Failed to fetch");
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, method, body });

      if (url === "/api/shopping/" && method === "GET") {
        return new Response(JSON.stringify({ items: serverItems }), { status: 200 });
      }
      if (url === "/api/shopping/1" && method === "PATCH") {
        serverItems = serverItems.map((i) => (i.id === "1" ? { ...i, done: Boolean((body as { done?: boolean }).done) } : i));
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      if (url === "/api/shopping/" && method === "POST") {
        const next = body as { text: string; low?: boolean };
        serverItems = [...serverItems, { id: "3", text: next.text, done: false, low: Boolean(next.low), category: "produce" }];
        return new Response(JSON.stringify({ item: serverItems[serverItems.length - 1] }), { status: 201 });
      }
      return new Response(null, { status: 404 });
    });

    // 1. First load online populates the localStorage cache.
    const first = render(<ShoppingList />);
    await screen.findByText("Milk");
    expect(readCache(localStorage, cacheKey(null))?.items).toHaveLength(2);
    first.unmount();

    // 2. Re-mount in the store with no signal: fetch fails, cached list is shown with the offline line.
    networkDown = true;
    render(<ShoppingList />);
    await screen.findByText("Milk");
    expect(screen.getByText(/Offline · showing the list from/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Add from This Week's Meals" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Edit Milk" }) as HTMLButtonElement).disabled).toBe(true);

    // 3. Tick Milk off and add Apples while offline.
    fireEvent.click(screen.getByRole("checkbox", { name: "Mark Milk bought" }));
    await waitFor(() => {
      expect((screen.getByRole("checkbox", { name: "Put Milk back on the list" }) as HTMLInputElement).checked).toBe(true);
    });
    fireEvent.change(screen.getByPlaceholderText("Milk, bread, apples"), { target: { value: "Apples" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await screen.findByText("Apples");
    expect(screen.getByText(/2 changes waiting to sync\./)).toBeTruthy();

    // 4. Signal returns: queued tick and add replay in order and the offline line clears.
    calls.length = 0;
    networkDown = false;
    window.dispatchEvent(new Event("online"));

    await waitFor(() => {
      expect(screen.queryByText(/Offline ·/)).toBeNull();
    });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET /api/shopping/",
      "PATCH /api/shopping/1",
      "POST /api/shopping/",
      "GET /api/shopping/",
    ]);
    expect(readCache(localStorage, cacheKey(null))?.pending).toEqual([]);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("keeps separate caches for the kitchen edit link and a signed-in phone", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ items: [initialItems[0]] }), { status: 200 }));

    render(
      <FamilyAuthProvider displayToken="kitchen-token">
        <ShoppingList />
      </FamilyAuthProvider>,
    );
    await screen.findByText("Milk");

    expect(readCache(localStorage, cacheKey("kitchen-token"))?.items).toHaveLength(1);
    expect(readCache(localStorage, cacheKey(null))).toBeNull();
  });
});
