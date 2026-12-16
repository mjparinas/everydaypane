import { describe, expect, it, vi } from "vitest";

import { useTestServer } from "@/test/server";

import { createAccount } from "./accounts";
import { registerMobileDevice } from "./mobile";
import { pushClaims } from "./push";
import { listSharedTimers, patchSharedTimer, startSharedTimer, sweepSharedTimers } from "./sharedTimers";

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

  it("refuses a seventh concurrent start under the cap", async () => {
    const account = await createAccount("Timers full", "timers-full@example.com");
    const starts = await Promise.all(
      Array.from({ length: 8 }, (_, i) => startSharedTimer(account.id, { label: `T${i}`, seconds: 60, by: "timers-full@example.com" })),
    );
    expect(starts.filter((t) => t !== "full")).toHaveLength(6);
    expect(starts.filter((t) => t === "full")).toHaveLength(2);
    expect(await listSharedTimers(account.id)).toHaveLength(6);
  });

  it("sweeps a finished timer through mobile_devices push once", async () => {
    vi.stubEnv("FCM_SERVICE_ACCOUNT", JSON.stringify({ project_id: "p", client_email: "x@p.iam.gserviceaccount.com", private_key: "bad" }));
    const account = await createAccount("Timers push home", "timers-push@example.com");
    await registerMobileDevice(
      { accountId: account.id, email: "timers-push@example.com" },
      { platform: "android", name: "Pixel", pushToken: "f".repeat(140), pushEnv: "production" },
      null,
    );
    const t0 = 1_700_000_000_000;
    const started = await startSharedTimer(account.id, { label: "Eggs", seconds: 10, by: "timers-push@example.com" }, t0);
    expect(started).not.toBe("full");
    if (started === "full") return;

    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await sweepSharedTimers(account.id, t0 + 15_000);
    await sweepSharedTimers(account.id, t0 + 20_000);
    // pushLater runs fire-and-forget outside a Next request; wait for the claim to land.
    await vi.waitFor(async () => {
      expect(await pushClaims(account.id)).toEqual([`timer:${started.id}`]);
    });
    errors.mockRestore();
  });
});
