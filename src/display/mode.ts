import { PERIODS } from "@/lib/config/periods";
import type { DashboardConfig } from "@/lib/config/schema";
import { currentPeriod, msUntilNextPeriod, type SunMinutes } from "@/lib/config/time";

export type WallModeOverride = { mode: "day" | "night"; startedAt: number };

/** Whether the schedule has reached a different mode since the override was selected. */
export function modeOverrideActive(
  override: WallModeOverride,
  schedule: DashboardConfig["schedule"],
  now: Date,
  timeZone: string,
  sun: SunMinutes | null,
): boolean {
  if (!Number.isFinite(override.startedAt) || override.startedAt > now.getTime()) return false;
  const start = new Date(override.startedAt);
  const scheduledMode = schedule[currentPeriod(schedule, start, timeZone, sun)].mode;
  let cursor = start;
  // Two cycles cover a missed change after a long sleep or reload, including coincident period starts.
  for (let i = 0; i < PERIODS.length * 2; i++) {
    const next = new Date(cursor.getTime() + msUntilNextPeriod(schedule, cursor, timeZone, sun) - cursor.getMilliseconds());
    if (next > now) return true;
    if (schedule[currentPeriod(schedule, next, timeZone, sun)].mode !== scheduledMode) return false;
    cursor = next;
  }
  return true;
}

function key(deviceId: string): string {
  return `everydaypane.mode.${deviceId}`;
}

export function readWallMode(deviceId: string): WallModeOverride | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(deviceId)) ?? "null");
    if (!value || typeof value !== "object") return null;
    const saved = value as Record<string, unknown>;
    if ((saved.mode !== "day" && saved.mode !== "night") || typeof saved.startedAt !== "number") return null;
    return { mode: saved.mode, startedAt: saved.startedAt };
  } catch {
    return null;
  }
}

export function saveWallMode(deviceId: string, value: WallModeOverride | null): void {
  try {
    if (value) localStorage.setItem(key(deviceId), JSON.stringify(value));
    else localStorage.removeItem(key(deviceId));
  } catch {
    // The control still works for this page when browser storage is unavailable.
  }
}
