import type { Period } from "./periods";
import type { Widget } from "./schema";

/** Whether a widget should mount for the current part of the day (Melvin, 2026-11-23). */
export function widgetVisible(widget: Widget, period: Period | null): boolean {
  const pick = widget.visiblePeriods;
  if (!pick?.length) return true;
  // No known period (shouldn't happen on the wall): hide period-gated widgets rather than show them all day.
  if (!period) return false;
  return pick.includes(period);
}
