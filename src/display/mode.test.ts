// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";

import { defaultConfig } from "@/lib/config/defaults";

import { modeOverrideActive, readWallMode, saveWallMode } from "./mode";

const zone = "America/Vancouver";
const at = (time: string) => new Date(`2026-11-17T${time}:00-07:00`);

describe("wall mode override", () => {
  beforeEach(() => localStorage.clear());

  it("lasts past periods with the same mode, but ends at the next mode change", () => {
    const schedule = defaultConfig().schedule;
    const override = { mode: "night" as const, startedAt: at("10:00").getTime() };
    expect(modeOverrideActive(override, schedule, at("17:59"), zone, null)).toBe(true);
    expect(modeOverrideActive(override, schedule, at("18:00"), zone, null)).toBe(false);
    expect(modeOverrideActive(override, schedule, at("09:00"), zone, null)).toBe(false);
    expect(modeOverrideActive(override, schedule, new Date("2026-11-18T10:00:00-07:00"), zone, null)).toBe(false);
  });

  it("uses sunrise and sunset and keeps an override when the schedule never changes mode", () => {
    const schedule = defaultConfig().schedule;
    schedule.evening.start = "sunset";
    const override = { mode: "night" as const, startedAt: at("15:00").getTime() };
    const sun = { sunrise: 480, sunset: 17 * 60 };
    expect(modeOverrideActive(override, schedule, at("16:59"), zone, sun)).toBe(true);
    expect(modeOverrideActive(override, schedule, at("17:00"), zone, sun)).toBe(false);
    schedule.evening.mode = "day";
    schedule.night.mode = "day";
    expect(modeOverrideActive(override, schedule, new Date("2026-11-20T15:00:00-07:00"), zone, sun)).toBe(true);
  });

  it("expires at the next morning after midnight", () => {
    const schedule = defaultConfig().schedule;
    const override = { mode: "day" as const, startedAt: at("23:00").getTime() };
    expect(modeOverrideActive(override, schedule, new Date("2026-11-18T05:59:00-07:00"), zone, null)).toBe(true);
    expect(modeOverrideActive(override, schedule, new Date("2026-11-18T06:00:00-07:00"), zone, null)).toBe(false);
  });

  it("stores overrides separately for each display and removes them", () => {
    const override = { mode: "night" as const, startedAt: at("10:00").getTime() };
    saveWallMode("kitchen", override);
    expect(readWallMode("kitchen")).toEqual(override);
    expect(readWallMode("bedroom")).toBeNull();
    saveWallMode("kitchen", null);
    expect(readWallMode("kitchen")).toBeNull();
  });
});
