// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { defaultConfig } from "@/lib/config/defaults";

import { barEdge, viewOverrideActive } from "./actionBar";

describe("action bar", () => {
  it("sits at the bottom in portrait and on the side in landscape", () => {
    expect(barEdge(true)).toBe("bottom");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1920 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 1080 });
    expect(barEdge(false)).toBe("side");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 800 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 1200 });
    expect(barEdge(false)).toBe("bottom");
  });

  it("keeps a chosen view until the part of the day changes", () => {
    const schedule = defaultConfig().schedule;
    const started = new Date("2026-12-10T18:00:00-07:00");
    const override = { viewId: "calendar", startedAt: started.getTime() };
    expect(viewOverrideActive(override, schedule, new Date("2026-12-10T18:30:00-07:00"), "America/Vancouver", null)).toBe(true);
    expect(viewOverrideActive(override, schedule, new Date("2026-12-10T23:00:00-07:00"), "America/Vancouver", null)).toBe(false);
  });
});
