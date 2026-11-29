// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { newWidget } from "@/lib/config/widgets";
import type { CalendarData, DisplayPayload } from "@/lib/display/types";

import { agenda, calendarMonth, monthHeading } from "./calendar";

const ctx = { payload: {} as DisplayPayload, timeZone: "America/Vancouver", hour12: true };

const data: CalendarData = {
  updatedAt: 1,
  from: "2026-11-22",
  to: "2026-12-01",
  events: [
    {
      id: "1",
      title: "Put Out Garbage/Recycling",
      start: "2026-11-22T20:00:00-07:00",
      end: "2026-11-22T20:30:00-07:00",
      allDay: false,
      color: "#c4a574",
      calendar: "Family",
    },
  ],
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe("agenda widget", () => {
  it("keeps a Today title without a second Today day label on today's schedule", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json(data))),
    );
    const el = document.createElement("div");
    const widget = { ...newWidget("agenda", "a", { x: 0, y: 0 }), title: "Today", range: "today" as const, days: 3 };
    const stop = agenda(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".w-label")?.textContent).toBe("Today");
    expect(el.querySelector(".ag-head")).toBeNull();
    expect(el.querySelector(".ag-title")?.textContent).toBe("Put Out Garbage/Recycling");
    stop();
  });

  it("still labels each day when the schedule shows upcoming days", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          Response.json({
            ...data,
            events: [
              ...data.events,
              {
                id: "2",
                title: "School concert",
                start: "2026-11-23T18:00:00-07:00",
                end: "2026-11-23T19:00:00-07:00",
                allDay: false,
                color: "#5b8def",
                calendar: "Family",
              },
            ],
          } satisfies CalendarData),
        ),
      ),
    );
    const el = document.createElement("div");
    const widget = { ...newWidget("agenda", "a", { x: 0, y: 0 }), title: "Schedule", range: "upcoming" as const, days: 3 };
    const stop = agenda(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);
    expect(el.querySelector(".w-label")?.textContent).toBe("Schedule");
    expect([...el.querySelectorAll(".ag-head")].map((n) => n.textContent)).toEqual(["Today", "Tomorrow"]);
    stop();
  });
});

describe("month calendar day details", () => {
  it("shows every event with its calendar colour and source, then closes from the button", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    const events = Array.from({ length: 8 }, (_, index) => ({
      id: String(index + 1),
      title: `Event ${index + 1}`,
      start: "2026-11-22T20:00:00-07:00",
      end: "2026-11-22T20:30:00-07:00",
      allDay: false,
      color: index === 0 ? "#c4a574" : "#5b8def",
      calendar: index < 4 ? "Family" : "School",
      location: index === 0 ? "Home" : undefined,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ ...data, events } satisfies CalendarData))),
    );
    const el = document.createElement("div");
    const widget = { ...newWidget("calendarMonth", "m", { x: 0, y: 0 }), showDayDetails: true };
    const stop = calendarMonth(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);

    expect(el.querySelector(".mo-days.mo-scroll")).not.toBeNull();
    el.querySelector<HTMLButtonElement>('.mo-day[data-date="2026-11-22"]')?.click();
    expect(document.querySelectorAll(".mo-detail-event")).toHaveLength(8);
    expect(document.querySelector(".mo-detail-event")?.getAttribute("style")).toContain("#c4a574");
    expect(document.querySelector(".mo-detail-source")?.textContent).toBe("Family");
    expect(document.querySelector(".mo-detail-location")?.textContent).toBe("Home");
    expect(el.querySelector(".mo-days.mo-scroll")).not.toBeNull();

    document.querySelector<HTMLButtonElement>(".mo-modal-close")?.click();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    stop();
  });

  it("opens on an empty day, dismisses on outside click, and respects the toggle", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json(data))),
    );
    const el = document.createElement("div");
    const widget = { ...newWidget("calendarMonth", "m", { x: 0, y: 0 }), showDayDetails: true };
    const stop = calendarMonth(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);

    el.querySelector<HTMLButtonElement>('.mo-day[data-date="2026-11-23"]')?.click();
    expect(document.querySelector(".mo-detail-empty")?.textContent).toBe("Nothing planned for this day.");
    document.querySelector(".mo-modal-backdrop")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    stop();

    document.body.replaceChildren();
    const disabledEl = document.createElement("div");
    const disabledWidget = { ...newWidget("calendarMonth", "m2", { x: 0, y: 0 }), showDayDetails: false };
    const stopDisabled = calendarMonth(disabledEl, disabledWidget, ctx);
    await vi.advanceTimersByTimeAsync(0);
    expect(disabledEl.querySelector(".mo-day-action")).toBeNull();
    stopDisabled();
  });
});

describe("month calendar scrolling heading", () => {
  const mountMonth = async (now: string, overrides: Partial<ReturnType<typeof newWidget<"calendarMonth">>> = {}) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(now));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json(data))),
    );
    const el = document.createElement("div");
    const widget = { ...newWidget("calendarMonth", "m", { x: 0, y: 0 }), ...overrides };
    const stop = calendarMonth(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);
    const daysEl = el.querySelector<HTMLElement>(".mo-days")!;
    const cur = () => el.querySelector<HTMLElement>(".mo-title-current");
    const next = () => el.querySelector<HTMLElement>(".mo-title-next");
    return { el, daysEl, cur, next, stop };
  };

  it("stays sticky while a month leads, slides proportionally through the crossover, and sticks on the next month", async () => {
    // 2026-11-17 with 6 weeks (Nov 15–Dec 26) and scrollWeeks 3:
    // rowH = 100px, gap = 3px => clientHeight = 306px, step = 103px.
    const { daysEl, cur, next, stop } = await mountMonth("2026-11-17T12:00:00-07:00", { weeks: 6, scrollWeeks: 3 });
    Object.defineProperty(daysEl, "clientHeight", { configurable: true, get: () => 306 });
    const scrollTo = (y: number) => {
      daysEl.scrollTop = y;
      daysEl.dispatchEvent(new Event("scroll"));
    };

    // At rest (0px): 16 Nov / 5 Dec (76% Nov) — sticky on November.
    scrollTo(0);
    expect(cur()?.textContent).toBe("November 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // Early scroll (30px, ~66% Nov): still in the sticky zone before the slide starts.
    scrollTo(30);
    expect(cur()?.textContent).toBe("November 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // Mid-crossover (~81px, ~50/50 Nov/Dec): November slides up ~50% while December slides in from the bottom ~50%.
    const shiftOf = (el: HTMLElement | null) => parseFloat(el?.style.transform.match(/-?\d+(\.\d+)?/)?.[0] ?? "0");
    scrollTo(62);
    const earlyShift = shiftOf(cur());
    scrollTo(81);
    expect(cur()?.textContent).toBe("November 2026");
    expect(next()?.hidden).toBe(false);
    expect(next()?.textContent).toBe("December 2026");
    const midShift = shiftOf(cur());
    const nextShift = shiftOf(next());
    expect(midShift).toBeLessThan(earlyShift);
    expect(midShift).toBeLessThan(-40);
    expect(midShift).toBeGreaterThan(-60);
    // Outgoing bottom meets incoming top (next sits exactly 100% below current).
    expect(nextShift - midShift).toBeCloseTo(100, 1);

    // Past the crossover (140px, ~31% Nov / 69% Dec): December settles cleanly and stays sticky.
    scrollTo(140);
    expect(cur()?.textContent).toBe("December 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // Scrolling back to the top returns smoothly to sticky November.
    scrollTo(0);
    expect(cur()?.textContent).toBe("November 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);
    stop();
  });

  it("never rests half-slid at the top or bottom scroll boundaries and handles year rollover", async () => {
    // 2026-11-28 with 6 weeks (Nov 22–Jan 2): December already leads at the very top (12 Dec vs 9 Nov).
    const topDec = await mountMonth("2026-11-28T12:00:00-07:00", { weeks: 6, scrollWeeks: 3 });
    Object.defineProperty(topDec.daysEl, "clientHeight", { configurable: true, get: () => 306 });
    topDec.daysEl.dispatchEvent(new Event("scroll"));
    expect(topDec.cur()?.textContent).toBe("December 2026");
    expect(topDec.cur()?.style.transform).toBe("");
    expect(topDec.next()?.hidden).toBe(true);
    topDec.stop();

    // 2026-11-01 with 6 weeks (Nov 1–Dec 12): December barely leads at the very bottom (12 Dec vs 9 Nov), so it settles cleanly at maxScroll.
    const botDec = await mountMonth("2026-11-01T12:00:00-07:00", { weeks: 6, scrollWeeks: 3 });
    Object.defineProperty(botDec.daysEl, "clientHeight", { configurable: true, get: () => 306 });
    botDec.daysEl.scrollTop = 309; // 3 * step (weeks 3..5)
    botDec.daysEl.dispatchEvent(new Event("scroll"));
    expect(botDec.cur()?.textContent).toBe("December 2026");
    expect(botDec.cur()?.style.transform).toBe("");
    expect(botDec.next()?.hidden).toBe(true);
    botDec.stop();

    // 2026-12-20 with 6 weeks (Dec 20–Jan 30): rolls over from December 2026 to January 2027.
    const newYear = await mountMonth("2026-12-20T12:00:00-07:00", { weeks: 6, scrollWeeks: 3 });
    Object.defineProperty(newYear.daysEl, "clientHeight", { configurable: true, get: () => 306 });
    newYear.daysEl.scrollTop = 0;
    newYear.daysEl.dispatchEvent(new Event("scroll"));
    expect(newYear.cur()?.textContent).toBe("December 2026");
    newYear.daysEl.scrollTop = 206;
    newYear.daysEl.dispatchEvent(new Event("scroll"));
    expect(newYear.cur()?.textContent).toBe("January 2027");
    expect(newYear.next()?.hidden).toBe(true);
    newYear.stop();
  });

  it("keeps a custom title fixed and snaps cleanly under reduced motion", async () => {
    const custom = await mountMonth("2026-11-17T12:00:00-07:00", { weeks: 6, scrollWeeks: 3, title: "Family Schedule" });
    expect(custom.el.querySelector(".mo-title")?.textContent).toBe("Family Schedule");
    expect(custom.cur()).toBeNull();
    custom.stop();

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true }) as MediaQueryList),
    );
    const reduced = await mountMonth("2026-11-17T12:00:00-07:00", { weeks: 6, scrollWeeks: 3 });
    Object.defineProperty(reduced.daysEl, "clientHeight", { configurable: true, get: () => 306 });
    reduced.daysEl.scrollTop = 70; // still >50% Nov, inside the slide band
    reduced.daysEl.dispatchEvent(new Event("scroll"));
    expect(reduced.cur()?.textContent).toBe("November 2026");
    expect(reduced.cur()?.style.transform).toBe("");
    expect(reduced.next()?.hidden).toBe(true);

    reduced.daysEl.scrollTop = 92; // >50% Dec, still inside the slide band
    reduced.daysEl.dispatchEvent(new Event("scroll"));
    expect(reduced.cur()?.textContent).toBe("December 2026");
    expect(reduced.cur()?.style.transform).toBe("");
    expect(reduced.next()?.hidden).toBe(true);
    reduced.stop();
  });

  it("breaks exact ties in favour of the earlier month", () => {
    const weeks = [
      ["2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"],
      ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"],
    ];
    expect(monthHeading(weeks)).toEqual({ current: "2026-11", next: null, progress: 0 });
  });
});
