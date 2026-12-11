import type { DashboardConfig, Theme } from "@/lib/config/schema";
import type { DisplayPayload } from "@/lib/display/types";
import type { PlanId } from "@/lib/plans";

/** Enough of a device for the display payload: id, name, and which view it shows (null = schedule). */
export type DisplayDevice = { id: string; name: string; viewId: string | null };

/** The settings a display needs: only reachable views, only the themes they use, no integration settings. */
export function displayPayload(
  config: DashboardConfig,
  version: number,
  device: DisplayDevice | null,
  previewViewId: string | null = null,
  opts: { instantRefresh?: boolean; brandMark?: boolean; plan?: PlanId } = {},
): DisplayPayload {
  const fixed = previewViewId ?? (device?.viewId && config.views.some((v) => v.id === device.viewId) ? device.viewId : null);
  const scheduled = config.schedule.enabled
    ? [config.schedule.morning.viewId, config.schedule.afternoon.viewId, config.schedule.evening.viewId, config.schedule.night.viewId]
    : [];
  const wanted = new Set(fixed ? [fixed] : scheduled.length ? scheduled : [config.views[0]?.id ?? ""]);
  // The screen saver's idle view (Melvin, 2026-11-26) travels too; a preview never shows the saver.
  const saver = config.screenSaver;
  if (!previewViewId && saver.idle && saver.shows === "view" && saver.viewId) wanted.add(saver.viewId);
  // The action bar can switch to any view, so those views and their themes travel too.
  if (config.actionBar.enabled && config.actionBar.showViews) for (const v of config.views) wanted.add(v.id);
  // Paging on the wall needs every view, including ones the schedule never shows.
  if (config.viewPaging.enabled) for (const v of config.views) wanted.add(v.id);
  const views = config.views.filter((v) => wanted.has(v.id));
  const themeIds = new Set([config.themeId, ...views.map((v) => v.themeId).filter((t): t is string => t !== null)]);
  const themes: Record<string, Theme> = {};
  for (const t of config.themes) if (themeIds.has(t.id)) themes[t.id] = t;
  const doorbell = config.integrations.homeAssistant.doorbell;
  return {
    plan: opts.plan ?? "paid",
    version,
    device: device ? { id: device.id, name: device.name } : null,
    name: config.name,
    location: { name: config.location.name, timeZone: config.location.timeZone },
    units: config.units,
    hour12: config.hour12,
    themes,
    themeId: config.themeId,
    views,
    fixedViewId: fixed ?? (config.schedule.enabled ? null : (views[0]?.id ?? null)),
    schedule: config.schedule,
    burnIn: config.burnIn,
    alerts: { enabled: config.alerts.enabled, banner: config.alerts.banner },
    doorbell: {
      enabled: Boolean(doorbell.entityId && doorbell.cameraEntityId),
      seconds: doorbell.seconds,
      entityId: doorbell.entityId,
      cameraEntityId: doorbell.cameraEntityId,
    },
    screenSaver: config.screenSaver,
    actionBar: config.actionBar,
    viewPaging: config.viewPaging,
    familyPeople: config.familyPeople.people,
    messagePopups: {
      enabled: config.messagePopups.enabled,
      readAloud: config.messagePopups.readAloud,
      cacheAmy: config.messagePopups.cacheAmy,
    },
    instantRefresh: opts.instantRefresh === true,
    brandMark: opts.brandMark === true,
  };
}
