import { describe, expect, it } from "vitest";

import { useTestServer } from "@/test/server";

import { createAccount } from "./accounts";
import { listSharedTimers, patchSharedTimer, startSharedTimer } from "./sharedTimers";

describe("shared kitchen timers", () => {
  useTestServer();

  it("starts, pauses and dismisses a household timer", async () => {
    const account = await createAccount("Timers home", "timers@example.com");
    const started = await startSharedTimer(account.id, { label: "Pasta", seconds: 600, by: "timers@example.com" });
    expect(started).not.toBe("full");
    if (started === "full") return;
    expect(started.label).toBe("Pasta");
    expect(started.endsAt).toBeTypeOf("number");

    const paused = await patchSharedTimer(account.id, started.id, "pause", "timers@example.com");
    expect(paused).not.toBe("missing");
    expect(paused).not.toBe("gone");
    if (paused === "missing" || paused === "gone") return;
    expect(paused.endsAt).toBeNull();
    expect(paused.leftMs).toBeGreaterThan(0);

    const gone = await patchSharedTimer(account.id, started.id, "dismiss", "timers@example.com");
    expect(gone).toBe("gone");
    expect(await listSharedTimers(account.id)).toEqual([]);
  });
});
