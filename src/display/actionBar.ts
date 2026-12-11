import type { DashboardConfig } from "@/lib/config/schema";
import { currentPeriod, type SunMinutes } from "@/lib/config/time";
import type { DisplayPayload } from "@/lib/display/types";

import { fill, h } from "./dom";

// Opt-in action bar (calendar-board inspired, 2026-12-10): bottom in portrait, side in landscape. A chosen view stays
// until the current part of the day ends, then the schedule takes over again.

export type ViewOverride = { viewId: string; startedAt: number };

const key = (deviceId: string) => `everydaypane.view.${deviceId}`;

export function readViewOverride(deviceId: string): ViewOverride | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(deviceId)) ?? "null");
    if (!value || typeof value !== "object") return null;
    const saved = value as Record<string, unknown>;
    if (typeof saved.viewId !== "string" || typeof saved.startedAt !== "number") return null;
    return { viewId: saved.viewId, startedAt: saved.startedAt };
  } catch {
    return null;
  }
}

export function saveViewOverride(deviceId: string, value: ViewOverride | null): void {
  try {
    if (value) localStorage.setItem(key(deviceId), JSON.stringify(value));
    else localStorage.removeItem(key(deviceId));
  } catch {
    // The bar still switches views for this page when storage is unavailable.
  }
}

export function viewOverrideActive(
  override: ViewOverride,
  schedule: DashboardConfig["schedule"],
  now: Date,
  timeZone: string,
  sun: SunMinutes | null,
): boolean {
  if (!Number.isFinite(override.startedAt) || override.startedAt > now.getTime()) return false;
  if (!schedule.enabled) return true;
  return currentPeriod(schedule, new Date(override.startedAt), timeZone, sun) === currentPeriod(schedule, now, timeZone, sun);
}

export function barEdge(portraitView: boolean): "bottom" | "side" {
  if (portraitView || window.innerHeight > window.innerWidth) return "bottom";
  return "side";
}

export function syncActionBar(
  app: HTMLElement,
  payload: DisplayPayload | null,
  shownViewId: string,
  mode: string,
  portraitView: boolean,
  handlers: { pickView: (viewId: string | null) => void; toggleMode: () => void },
): void {
  const bar = payload?.actionBar;
  const existing = app.querySelector(".action-bar");
  const root = document.documentElement;
  if (!payload || !bar?.enabled) {
    existing?.remove();
    root.classList.remove("bar-bottom", "bar-side", "bar-daynight");
    return;
  }
  const edge = barEdge(portraitView);
  root.classList.toggle("bar-bottom", edge === "bottom");
  root.classList.toggle("bar-side", edge === "side");
  root.classList.toggle("bar-daynight", bar.showDayNight);
  const nav = existing instanceof HTMLElement ? existing : h("nav", { class: "action-bar", "aria-label": "Views" });
  nav.className = `action-bar bar-${edge}`;
  const buttons: HTMLElement[] = [];
  if (bar.showViews) {
    for (const view of payload.views) {
      const b = h(
        "button",
        { type: "button", class: view.id === shownViewId ? "on" : "", "aria-current": view.id === shownViewId ? "page" : undefined },
        view.name,
      );
      b.addEventListener("click", () => handlers.pickView(view.id));
      buttons.push(b);
    }
    const schedule = h("button", { type: "button" }, "Schedule");
    schedule.addEventListener("click", () => handlers.pickView(null));
    buttons.push(schedule);
  }
  if (bar.showDayNight) {
    const b = h(
      "button",
      { type: "button", "aria-label": mode === "night" ? "Show day mode" : "Show night mode" },
      mode === "night" ? "Day" : "Night",
    );
    b.addEventListener("click", () => handlers.toggleMode());
    buttons.push(b);
  }
  fill(nav, ...buttons);
  if (!existing) app.append(nav);
}
