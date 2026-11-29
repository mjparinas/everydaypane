import { addDays, byDay, dayLabel, eventDays, eventTime, isWeekend, localDate, monthGrid, weeksFrom } from "@/lib/calendar";
import type { CalendarData, CalendarEvent } from "@/lib/display/types";

import { subscribe } from "../api";
import { fill, fillTile, h, setText } from "../dom";
import { fmt } from "../format";
import { everyMinute } from "../ticker";
import type { Mount } from "./types";

// The today schedule and the month view. Both share one calendar feed (refreshed every five minutes) and redraw once a
// minute only when something they show has changed (an event ending, or midnight).

const FEED = "calendar";
const EVERY = 5 * 60_000;

const notConnected = () => h("div", { class: "w-empty" }, "Connect a calendar under Settings › Calendars.");

function row(e: CalendarEvent, date: string, ctx: { timeZone: string; hour12: boolean }, now: number) {
  const past = !e.allDay && Date.parse(e.end) <= now;
  return h(
    "li",
    { class: `ag-row${past ? " ag-past" : ""}` },
    h("span", { class: "ag-dot", style: `background:${e.color}`, "aria-hidden": "true" }),
    h("span", { class: "ag-time" }, eventTime(e, date, ctx.timeZone, ctx.hour12)),
    h("span", { class: "ag-title" }, e.title, e.location ? h("span", { class: "ag-where" }, ` · ${e.location}`) : null),
  );
}

export const agenda: Mount<"agenda"> = (el, w, ctx) => {
  const root = h("div", { class: "w-agenda" }, h("div", { class: "w-empty" }, "Loading the calendar…"));
  el.append(root);
  const tile = fillTile(el, root, 18);
  let data: CalendarData | null = null;
  let drawn = "";

  const draw = (now: number) => {
    if (!data) return;
    if (data.connected === false) return fill(root, notConnected());
    const today = localDate(now, ctx.timeZone);
    const days = byDay(data.events, ctx.timeZone);
    const dates = w.range === "today" ? [today] : Array.from({ length: w.days }, (_, i) => addDays(today, i));
    // Skip the redraw when nothing visible changed (same data, same day, no event has ended since).
    const ended = data.events.filter((e) => !e.allDay && Date.parse(e.end) <= now).length;
    const sig = `${data.updatedAt}|${today}|${ended}`;
    if (sig === drawn) return;
    drawn = sig;

    const groups = dates.map((d) => ({ d, list: days.get(d) ?? [] })).filter((g, i) => g.list.length || (w.range === "today" && i === 0));
    if (!groups.some((g) => g.list.length)) {
      fill(
        root,
        w.title ? h("div", { class: "w-label" }, w.title) : null,
        h("div", { class: "w-empty ag-free" }, w.range === "today" ? "Nothing on today" : "Nothing coming up"),
      );
      return;
    }
    fill(
      root,
      w.title ? h("div", { class: "w-label" }, w.title) : null,
      ...groups.map((g) =>
        h(
          "section",
          { class: "ag-day" },
          // Only the upcoming range needs a day label; for today the widget title (or the range itself) already says it.
          w.range === "upcoming" ? h("h3", { class: "ag-head" }, dayLabel(g.d, today)) : null,
          h("ul", { class: "ag-list" }, ...g.list.map((e) => row(e, g.d, ctx, now))),
        ),
      ),
    );
    tile.fit();
  };

  const stopFeed = subscribe<CalendarData>(FEED, EVERY, (d) => {
    data = d;
    draw(Date.now());
  });
  const stopTick = everyMinute((now) => draw(now.getTime()));
  return () => {
    stopFeed();
    stopTick();
    tile.stop();
  };
};

/** Gap between week rows in `.mo-grid` (must match display.css). */
const MO_GAP_PX = 3;
/** Smallest event title size when fitting (Melvin, 2026-11-22). */
const FIT_FLOOR_PX = 8;
/** Half-width of the share band around 50/50 where the outgoing month title slides up as the next slides in. */
const TITLE_SLIDE_BAND = 0.12;
/** Snap tiny edge fractions so subpixel scroll rounding never leaves a clipped sliver at rest. */
const TITLE_SLIDE_EPS = 0.005;

export interface MonthHeading {
  /** Earlier (or sole) visible month in YYYY-MM. */
  current: string;
  /** Later visible month in YYYY-MM while sliding between two months, or null when sticky. */
  next: string | null;
  /** 0 when sticky; (0, 1) while `current` slides up and `next` slides in from the bottom. */
  progress: number;
}

export const calendarMonth: Mount<"calendarMonth"> = (el, w, ctx) => {
  const root = h("div", { class: "w-month" }, h("div", { class: "w-empty" }, "Loading the calendar…"));
  el.append(root);
  let data: CalendarData | null = null;
  let drawn = "";
  let closeDetails: (() => void) | null = null;
  let stopScroll: (() => void) | null = null;

  const draw = (now: number) => {
    if (!data) return;
    if (data.connected === false) {
      stopScroll?.();
      stopScroll = null;
      root.className = "w-month";
      return fill(root, notConnected());
    }
    const today = localDate(now, ctx.timeZone);
    const sig = `${data.updatedAt}|${today}|${el.clientHeight}|${w.fitTitles}|${w.scrollWeeks}|${w.showDayDetails}`;
    if (sig === drawn) return;
    drawn = sig;
    stopScroll?.();
    stopScroll = null;

    // Whole month (the default) or a rolling run of weeks starting with this one; weekends dropped if switched off.
    const rolling = w.weeks !== undefined;
    const weeks = (rolling ? weeksFrom(today, w.weekStartsOn, w.weeks ?? 1) : monthGrid(today, w.weekStartsOn)).map((wk) =>
      w.showWeekends ? wk : wk.filter((d) => !isWeekend(d)),
    );
    const days = byDay(data.events, ctx.timeZone);
    const month = today.slice(0, 7);
    const weekdayNames = (weeks[0] ?? []).map((d) => fmt("UTC", { weekday: "short" }).format(Date.parse(`${d}T12:00:00Z`)));
    const cols = w.showWeekends ? "mo-grid" : "mo-grid mo-5";
    // More weeks than scrollWeeks: size each row as if only scrollWeeks fit, and scroll the rest (Melvin, 2026-11-22).
    const scrolling = weeks.length > w.scrollWeeks;
    const rows = scrolling
      ? `repeat(${weeks.length},minmax(calc((100% - ${(w.scrollWeeks - 1) * MO_GAP_PX}px) / ${w.scrollWeeks}),0))`
      : `repeat(${weeks.length},minmax(0,1fr))`;

    // Show a single dominant month heading (never "Month – Month"); while scrolling across months, track the scroll.
    const dynamicTitle = w.showTitle && !w.title && rolling && scrolling;
    let curSpan: HTMLSpanElement | null = null;
    let nextSpan: HTMLSpanElement | null = null;
    let titleEl: HTMLDivElement | null = null;
    if (w.showTitle) {
      if (dynamicTitle) {
        curSpan = h("span", { class: "mo-title-line mo-title-current" });
        nextSpan = h("span", { class: "mo-title-line mo-title-next", hidden: true, "aria-hidden": "true" });
        titleEl = h("div", { class: "mo-title mo-title-slide" }, curSpan, nextSpan);
      } else {
        const text = w.title || monthLabel(rolling ? monthHeading(weeks).current || month : month);
        titleEl = h("div", { class: "mo-title" }, text);
      }
    }

    const daysEl = h(
      "div",
      { class: `${cols} mo-days${scrolling ? " mo-scroll" : ""}`, style: `grid-template-rows:${rows}` },
      ...weeks.flat().map((d) => {
        const list = days.get(d) ?? [];
        const dateText = fmt("UTC", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(noon(d));
        const contents = [
          // In rolling weeks the first of a month says which month it starts ("Dec 1").
          h("div", { class: "mo-num" }, rolling && d.endsWith("-01") ? shortDate(d) : String(Number(d.slice(8)))),
          ...list.map((e) =>
            h(
              "div",
              { class: `mo-ev${e.allDay ? " mo-all" : ""}`, style: `--c:${e.color}` },
              e.allDay ? null : h("span", { class: "mo-t" }, eventTime(e, d, ctx.timeZone, ctx.hour12).replace(/^Until /, "→")),
              e.title,
            ),
          ),
        ];
        const classes = `mo-day${!rolling && d.slice(0, 7) !== month ? " mo-out" : ""}${d === today ? " mo-today" : ""}${d < today ? " mo-past" : ""}`;
        if (!w.showDayDetails) return h("div", { class: classes, "data-date": d }, ...contents);
        const count = list.length ? `${list.length} event${list.length === 1 ? "" : "s"}` : "no events";
        const cell = h(
          "button",
          { type: "button", class: `${classes} mo-day-action`, "data-date": d, "aria-label": `${dateText}, ${count}` },
          ...contents,
        );
        cell.addEventListener("click", () => {
          closeDetails = openDayDetails(d, list, cell, ctx);
        });
        return cell;
      }),
    );

    root.className = w.fitTitles ? "w-month mo-fit" : "w-month";
    fill(
      root,
      titleEl,
      h("div", { class: `${cols} mo-names`, "aria-hidden": "true" }, ...weekdayNames.map((n) => h("div", { class: "mo-name" }, n))),
      daysEl,
    );
    if (curSpan && nextSpan) {
      const cur = curSpan;
      const next = nextSpan;
      const syncTitle = () => {
        const weights = visibleWeekWeights(daysEl, weeks, w.scrollWeeks);
        applyMonthHeading(cur, next, monthHeading(weeks, weights, w.scrollWeeks), month);
      };
      syncTitle();
      daysEl.addEventListener("scroll", syncTitle, { passive: true });
      stopScroll = () => daysEl.removeEventListener("scroll", syncTitle);
    }
    for (const day of root.querySelectorAll<HTMLElement>(".mo-day")) {
      if (w.fitTitles) fitDayTitles(day);
      trimDay(day);
    }
  };

  const stopFeed = subscribe<CalendarData>(FEED, EVERY, (d) => {
    data = d;
    draw(Date.now());
  });
  const stopTick = everyMinute((now) => draw(now.getTime()));
  return () => {
    stopScroll?.();
    closeDetails?.();
    stopFeed();
    stopTick();
  };
};

function openDayDetails(
  date: string,
  events: CalendarEvent[],
  trigger: HTMLButtonElement,
  ctx: { timeZone: string; hour12: boolean },
): () => void {
  const dateText = fmt("UTC", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(noon(date));
  const closeButton = h("button", { type: "button", class: "mo-modal-close", "aria-label": "Close day details" }, "×");
  const dialog = h(
    "section",
    { class: "mo-modal-card", role: "dialog", "aria-modal": "true", "aria-label": `Events on ${dateText}` },
    h(
      "header",
      { class: "mo-modal-header" },
      h(
        "div",
        {},
        h("h2", { class: "mo-modal-title" }, dateText),
        h("p", { class: "mo-modal-count" }, events.length ? `${events.length} event${events.length === 1 ? "" : "s"}` : "A clear day"),
      ),
      closeButton,
    ),
    events.length
      ? h(
          "div",
          { class: "mo-detail-list" },
          ...events.map((event) =>
            h(
              "article",
              { class: "mo-detail-event", style: `--c:${event.color}` },
              h(
                "div",
                { class: "mo-detail-meta" },
                h("span", { class: "mo-detail-time" }, eventTime(event, date, ctx.timeZone, ctx.hour12)),
                h("span", { class: "mo-detail-source" }, event.calendar),
              ),
              h("div", { class: "mo-detail-name" }, event.title),
              event.location ? h("div", { class: "mo-detail-location" }, event.location) : null,
            ),
          ),
        )
      : h("p", { class: "mo-detail-empty" }, "Nothing planned for this day."),
  );
  const backdrop = h("div", { class: "mo-modal-backdrop", role: "presentation" }, dialog);
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    backdrop.remove();
    if (trigger.isConnected) trigger.focus();
  };
  closeButton.addEventListener("click", close);
  backdrop.addEventListener("click", (event) => {
    if (event.target === backdrop) close();
  });
  backdrop.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      event.preventDefault();
      closeButton.focus();
    }
  });
  document.body.append(backdrop);
  closeButton.focus();
  return close;
}

const noon = (d: string) => Date.parse(`${d}T12:00:00Z`);
const shortDate = (d: string) => fmt("UTC", { month: "short", day: "numeric" }).format(noon(d));

/** Formats a YYYY-MM key as "November 2026". */
function monthLabel(ym: string): string {
  return fmt("UTC", { month: "long", year: "numeric" }).format(noon(`${ym}-01`));
}

/**
 * Picks the single month heading to show and, while scrolling between two months, how far the outgoing title has slid
 * up as the incoming title slides in from the bottom (Melvin, 2026-11-28). A month stays sticky while it clearly leads;
 * around the 50/50 crossover the outgoing title moves in proportion to how much of that month is left.
 */
export function monthHeading(weeks: string[][], rowWeights?: number[], scrollWeeks?: number): MonthHeading {
  const totals = new Map<string, number>();
  for (let i = 0; i < weeks.length; i++) {
    const wk = weeks[i];
    const weight = rowWeights ? (rowWeights[i] ?? 0) : 1;
    if (!wk || weight <= 0) continue;
    for (const day of wk) {
      const ym = day.slice(0, 7);
      totals.set(ym, (totals.get(ym) ?? 0) + weight);
    }
  }
  const entries = [...totals.entries()];
  // Descending by visible weight; Map insertion order breaks ties in favour of the earlier month.
  const byWeight = [...entries].sort((a, b) => b[1] - a[1]);
  const top = byWeight[0];
  if (!top) return { current: "", next: null, progress: 0 };
  const runnerUp = byWeight[1];
  if (!rowWeights || !scrollWeeks || weeks.length <= scrollWeeks || !runnerUp) {
    return { current: top[0], next: null, progress: 0 };
  }

  const [first, second] = top[0] <= runnerUp[0] ? [top, runnerUp] : [runnerUp, top];
  const [earlier, earlierW] = first;
  const [later, laterW] = second;
  const pairTotal = earlierW + laterW;
  const share = pairTotal > 0 ? earlierW / pairTotal : 1;

  // Reachable share range of `earlier` over `earlier + later` across the scroll span so the title never sits half-slid
  // at the very top or bottom of the grid.
  let minShare = 1;
  let maxShare = 0;
  for (let start = 0; start <= weeks.length - scrollWeeks; start++) {
    let a = 0;
    let b = 0;
    for (let r = start; r < start + scrollWeeks; r++) {
      for (const day of weeks[r] ?? []) {
        const ym = day.slice(0, 7);
        if (ym === earlier) a++;
        else if (ym === later) b++;
      }
    }
    if (a + b > 0) {
      const s = a / (a + b);
      if (s < minShare) minShare = s;
      if (s > maxShare) maxShare = s;
    }
  }

  if (maxShare < 0.5) return { current: later, next: null, progress: 0 };
  if (minShare >= 0.5) return { current: earlier, next: null, progress: 0 };

  const hi = Math.min(0.5 + TITLE_SLIDE_BAND, maxShare);
  const lo = Math.max(0.5 - TITLE_SLIDE_BAND, minShare);
  if (share >= hi) return { current: earlier, next: null, progress: 0 };
  if (share <= lo) return { current: later, next: null, progress: 0 };

  const progress = (hi - share) / (hi - lo);
  if (progress <= TITLE_SLIDE_EPS) return { current: earlier, next: null, progress: 0 };
  if (progress >= 1 - TITLE_SLIDE_EPS) return { current: later, next: null, progress: 0 };
  return { current: earlier, next: later, progress };
}

function visibleWeekWeights(daysEl: HTMLElement, weeks: string[][], scrollWeeks: number): number[] {
  const box = daysEl.getBoundingClientRect();
  const cells = daysEl.children;
  const firstCell = cells[0];
  if (box.height > 0 && firstCell) {
    const firstRect = firstCell.getBoundingClientRect();
    if (firstRect.height > 0) {
      const weights: number[] = [];
      let idx = 0;
      for (let i = 0; i < weeks.length; i++) {
        const wk = weeks[i];
        const cell = cells[idx];
        idx += wk?.length ?? 0;
        if (!cell) {
          weights.push(0);
          continue;
        }
        const r = i === 0 ? firstRect : cell.getBoundingClientRect();
        weights.push(Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top)));
      }
      return weights;
    }
  }
  const viewH = daysEl.clientHeight;
  if (viewH > 0) {
    const rowH = (viewH - (scrollWeeks - 1) * MO_GAP_PX) / scrollWeeks;
    const step = rowH + MO_GAP_PX;
    const top = daysEl.scrollTop;
    const bottom = top + viewH;
    return weeks.map((_, i) => {
      const rowTop = i * step;
      return Math.max(0, Math.min(rowTop + rowH, bottom) - Math.max(rowTop, top));
    });
  }
  return weeks.map((_, i) => (i < scrollWeeks ? 1 : 0));
}

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

function applyMonthHeading(cur: HTMLSpanElement, next: HTMLSpanElement, heading: MonthHeading, fallbackMonth: string): void {
  const curMonth = heading.current || fallbackMonth;
  if (heading.next && heading.progress > 0 && !reducedMotion()) {
    setText(cur, monthLabel(curMonth));
    cur.style.transform = `translateY(${(-heading.progress * 100).toFixed(2)}%)`;
    next.hidden = false;
    setText(next, monthLabel(heading.next));
    next.style.transform = `translateY(${((1 - heading.progress) * 100).toFixed(2)}%)`;
    return;
  }
  const stickyMonth = heading.next && heading.progress >= 0.5 ? heading.next : curMonth;
  setText(cur, monthLabel(stickyMonth));
  cur.style.transform = "";
  if (!next.hidden || next.textContent) {
    next.hidden = true;
    next.textContent = "";
    next.style.transform = "";
  }
}

/**
 * Shrinks each event's font until its full title fits (wrap is already on via `.mo-fit`). Busy days still go through
 * trimDay afterward for “+N more” (Melvin, 2026-11-22).
 */
export function fitDayTitles(day: HTMLElement): void {
  for (const ev of day.querySelectorAll<HTMLElement>(".mo-ev")) {
    if (ev.scrollWidth <= ev.clientWidth && ev.scrollHeight <= ev.clientHeight) continue;
    let px = parseFloat(getComputedStyle(ev).fontSize);
    if (!Number.isFinite(px) || px <= FIT_FLOOR_PX) continue;
    while (px > FIT_FLOOR_PX && (ev.scrollWidth > ev.clientWidth || ev.scrollHeight > ev.clientHeight)) {
      px = Math.max(FIT_FLOOR_PX, px - 0.5);
      ev.style.fontSize = `${px}px`;
    }
  }
}

/**
 * Drops the events that don't fit in a day's box and says how many are hidden. Measured once per redraw (a few times
 * an hour at most), which is cheaper and more accurate than guessing line heights for every screen size.
 */
function trimDay(day: HTMLElement): void {
  const events = [...day.querySelectorAll<HTMLElement>(".mo-ev")];
  if (!events.length || day.scrollHeight <= day.clientHeight) return;
  const colours = events.slice(0, 4).map((e) => e.style.getPropertyValue("--c"));
  let hidden = 0;
  const more = h("div", { class: "mo-more" });
  day.append(more);
  while (events.length && day.scrollHeight > day.clientHeight) {
    events.pop()?.remove();
    hidden++;
    more.textContent = `+${hidden} more`;
  }
  if (!events.length) {
    // Not even one line fits: coloured dots show that something is on.
    more.replaceWith(h("div", { class: "mo-dots" }, ...colours.map((c) => h("i", { style: `background:${c}` }))));
  }
}

export const calendarWeek: Mount<"calendarWeek"> = (el, w, ctx) => {
  const root = h("div", { class: "w-week" }, h("div", { class: "w-empty" }, "Loading the calendar…"));
  el.append(root);
  const tile = fillTile(el, root, 16);
  let data: CalendarData | null = null;
  const draw = (now: number) => {
    if (!data) return;
    if (data.connected === false) return fill(root, notConnected());
    const today = localDate(now, ctx.timeZone);
    const week = weeksFrom(today, w.weekStartsOn, 1)[0] ?? [];
    const days = w.showWeekends ? week : week.filter((d) => !isWeekend(d));
    const map = byDay(data.events, ctx.timeZone);
    fill(
      root,
      w.title ? h("div", { class: "w-label" }, w.title) : null,
      h(
        "div",
        { class: "wk-grid", style: `--n:${days.length}` },
        ...days.map((d) => {
          const list = (map.get(d) ?? []).slice(0, 5);
          return h(
            "section",
            { class: `wk-col${d === today ? " wk-today" : ""}` },
            h("h3", { class: "wk-head" }, dayLabel(d, today)),
            list.length
              ? h(
                  "ul",
                  { class: "wk-list" },
                  ...list.map((e) => h("li", { class: "wk-ev" }, h("span", { class: "wk-dot", style: `background:${e.color}` }), e.title)),
                )
              : h("div", { class: "wk-free" }, "—"),
          );
        }),
      ),
    );
    tile.fit();
  };
  const stopFeed = subscribe<CalendarData>(FEED, EVERY, (d) => {
    data = d;
    draw(Date.now());
  });
  const stopTick = everyMinute((now) => draw(now.getTime()));
  return () => {
    stopFeed();
    stopTick();
    tile.stop();
  };
};

function upcoming(data: CalendarData, timeZone: string, now: number): CalendarEvent[] {
  return data.events
    .filter((e) => {
      const end = e.allDay ? Date.parse(`${e.end.slice(0, 10)}T00:00:00Z`) + 86_400_000 : Date.parse(e.end);
      return end > now;
    })
    .sort((a, b) => {
      const sa = a.allDay ? Date.parse(`${a.start.slice(0, 10)}T00:00:00Z`) : Date.parse(a.start);
      const sb = b.allDay ? Date.parse(`${b.start.slice(0, 10)}T00:00:00Z`) : Date.parse(b.start);
      return sa - sb;
    });
}

export const calendarUpNext: Mount<"calendarUpNext"> = (el, w, ctx) => {
  const root = h("div", { class: "w-upnext" }, h("div", { class: "w-empty" }, "Loading the calendar…"));
  el.append(root);
  const tile = fillTile(el, root, 18);
  let data: CalendarData | null = null;
  const draw = (now: number) => {
    if (!data) return;
    if (data.connected === false) return fill(root, notConnected());
    const list = upcoming(data, ctx.timeZone, now);
    const next = list[0];
    const more = list.slice(1, w.count);
    if (!next) {
      fill(root, w.title ? h("div", { class: "w-label" }, w.title) : null, h("div", { class: "w-empty" }, "Nothing coming up"));
      return;
    }
    const today = localDate(now, ctx.timeZone);
    const day = eventDays(next, ctx.timeZone)[0] ?? today;
    fill(
      root,
      w.title ? h("div", { class: "w-label" }, w.title) : null,
      h(
        "div",
        { class: "un-hero" },
        h("span", { class: "un-dot", style: `background:${next.color}` }),
        h("div", { class: "un-time" }, eventTime(next, day, ctx.timeZone, ctx.hour12)),
        h("div", { class: "un-title" }, next.title),
      ),
      more.length
        ? h(
            "ul",
            { class: "un-list" },
            ...more.map((e) => {
              const d = eventDays(e, ctx.timeZone)[0] ?? today;
              return h(
                "li",
                { class: "un-row" },
                h("span", { class: "un-dot", style: `background:${e.color}` }),
                eventTime(e, d, ctx.timeZone, ctx.hour12),
                " ",
                e.title,
              );
            }),
          )
        : null,
    );
    tile.fit();
  };
  const stopFeed = subscribe<CalendarData>(FEED, EVERY, (d) => {
    data = d;
    draw(Date.now());
  });
  const stopTick = everyMinute((now) => draw(now.getTime()));
  return () => {
    stopFeed();
    stopTick();
    tile.stop();
  };
};
