import type { DisplayPayload } from "@/lib/display/types";

import { fill, h } from "./dom";

// Opt-in paging through views on the wall (2026-12-10). Views still follow the time of day until someone pages.
// A chosen view stays until the next part of the day, the same as a view picked on the action bar.

export function pageView(ids: string[], current: string, delta: number): string | null {
  if (ids.length < 2 || !delta) return null;
  const at = ids.indexOf(current);
  const from = at < 0 ? 0 : at;
  return ids[(from + delta + ids.length * 8) % ids.length] ?? null;
}

/** 1 for the next view, -1 for the previous, or 0 when the gesture is too short or mostly vertical. */
export function swipePage(dx: number, dy: number): number {
  if (Math.abs(dx) < 70 || Math.abs(dx) <= Math.abs(dy) * 1.4) return 0;
  return dx < 0 ? 1 : -1;
}

export function swipeBlocked(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest("button, a, input, textarea, select, canvas, video, .action-bar, .view-pager, .mo-modal-backdrop, .ch-pin"),
  );
}

export function syncViewPager(
  app: HTMLElement,
  payload: DisplayPayload | null,
  shownViewId: string,
  handlers: { pickView: (viewId: string | null) => void },
): void {
  const existing = app.querySelector(".view-pager");
  if (!payload?.viewPaging?.enabled || payload.views.length < 2) {
    existing?.remove();
    document.documentElement.classList.remove("view-paging");
    return;
  }
  document.documentElement.classList.add("view-paging");
  const nav = existing instanceof HTMLElement ? existing : h("nav", { class: "view-pager", "aria-label": "Views" });
  const prev = h("button", { type: "button", "aria-label": "Previous View" }, "Previous");
  const next = h("button", { type: "button", "aria-label": "Next View" }, "Next");
  const schedule = h("button", { type: "button" }, "Schedule");
  prev.addEventListener("click", () => {
    const id = pageView(
      payload.views.map((v) => v.id),
      shownViewId,
      -1,
    );
    if (id) handlers.pickView(id);
  });
  next.addEventListener("click", () => {
    const id = pageView(
      payload.views.map((v) => v.id),
      shownViewId,
      1,
    );
    if (id) handlers.pickView(id);
  });
  schedule.addEventListener("click", () => handlers.pickView(null));
  const dots = payload.views.map((view) => {
    const b = h("button", {
      type: "button",
      class: `view-pager-dot${view.id === shownViewId ? " on" : ""}`,
      "aria-label": view.name,
      "aria-current": view.id === shownViewId ? "page" : undefined,
    });
    b.addEventListener("click", () => handlers.pickView(view.id));
    return b;
  });
  fill(nav, prev, h("div", { class: "view-pager-dots" }, ...dots), next, schedule);
  if (!existing) app.append(nav);
}
