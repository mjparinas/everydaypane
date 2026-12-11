// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { newWidget } from "@/lib/config/widgets";
import type { CalendarData, DisplayPayload } from "@/lib/display/types";

import { agenda, calendarMonth, calendarUpNext, calendarWeek, monthHeading } from "./calendar";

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

const sharedPeople = [
  { id: "sam", name: "Sam", color: "#e8590c", face: "photo" as const, photo: "sam-face" },
  { id: "alex", name: "Alex", color: "#1c7ed6", face: "photo" as const, photo: "alex-face" },
  { id: "jo", name: "Jo", color: "#2f9e44", face: "photo" as const, photo: "jo-face" },
  { id: "kim", name: "Kim", color: "#9c36b5", face: "photo" as const, photo: "kim-face" },
];

const sharedEvent = {
  id: "both",
  title: "Soccer",
  start: "2026-11-22T18:00:00-07:00",
  end: "2026-11-22T19:00:00-07:00",
  allDay: false,
  color: "#5b8def",
  calendar: "Family",
  personId: "sam",
  personName: "Sam",
  personColor: "#e8590c",
  personFace: "photo" as const,
  personPhoto: "sam-face",
  people: sharedPeople,
};

function facePhotos(root: ParentNode): string[] {
  return [...root.querySelectorAll(".cal-face img")].map((img) => img.getAttribute("src") ?? "");
}

describe("calendar people faces", () => {
  it("shows every person's photo on a month event, including the second", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ ...data, events: [sharedEvent] } satisfies CalendarData))),
    );
    const el = document.createElement("div");
    const widget = { ...newWidget("calendarMonth", "m", { x: 0, y: 0 }), showAvatars: true, avatarStyle: "photo" as const };
    const stop = calendarMonth(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);
    const event = el.querySelector('.mo-day[data-date="2026-11-22"] .mo-ev');
    expect(facePhotos(event!)).toEqual([
      expect.stringContaining("sam-face"),
      expect.stringContaining("alex-face"),
      expect.stringContaining("jo-face"),
      expect.stringContaining("kim-face"),
    ]);
    expect(event?.querySelector(".cal-face-more")).toBeNull();
    expect(event?.textContent).not.toMatch(/\+\d/);
    stop();
  });

  it("shows every person's photo on the schedule, week and up next", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json({ ...data, events: [sharedEvent] } satisfies CalendarData))),
    );
    const expected = [
      expect.stringContaining("sam-face"),
      expect.stringContaining("alex-face"),
      expect.stringContaining("jo-face"),
      expect.stringContaining("kim-face"),
    ];

    const agendaEl = document.createElement("div");
    const stopAgenda = agenda(agendaEl, { ...newWidget("agenda", "a", { x: 0, y: 0 }), range: "today", avatarStyle: "photo" }, ctx);
    await vi.advanceTimersByTimeAsync(0);
    expect(facePhotos(agendaEl)).toEqual(expected);
    expect(agendaEl.querySelector(".cal-face-more")).toBeNull();
    stopAgenda();

    const weekEl = document.createElement("div");
    const stopWeek = calendarWeek(weekEl, { ...newWidget("calendarWeek", "w", { x: 0, y: 0 }), avatarStyle: "photo" }, ctx);
    await vi.advanceTimersByTimeAsync(0);
    expect(facePhotos(weekEl)).toEqual(expected);
    expect(weekEl.querySelector(".cal-face-more")).toBeNull();
    stopWeek();

    const nextEl = document.createElement("div");
    const stopNext = calendarUpNext(nextEl, { ...newWidget("calendarUpNext", "u", { x: 0, y: 0 }), avatarStyle: "photo" }, ctx);
    await vi.advanceTimersByTimeAsync(0);
    expect(facePhotos(nextEl)).toEqual(expected);
    expect(nextEl.querySelector(".cal-face-more")).toBeNull();
    stopNext();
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
    expect(document.querySelector(".mo-detail-event .cal-face")).toBeNull();
    expect(el.querySelector(".mo-days.mo-scroll")).not.toBeNull();

    document.querySelector<HTMLButtonElement>(".mo-modal-close")?.click();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    stop();
  });

  it("shows each person's face beside the events in the day details popup", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-22T12:00:00-07:00"));
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          Response.json({
            ...data,
            events: [
              {
                id: "sam",
                title: "Dentist",
                start: "2026-11-22T16:00:00-07:00",
                end: "2026-11-22T17:00:00-07:00",
                allDay: false,
                color: "#5b8def",
                calendar: "Family",
                personId: "sam",
                personName: "Sam",
                personColor: "#e8590c",
                personFace: "initials",
                people: [{ id: "sam", name: "Sam", color: "#e8590c", face: "initials" }],
              },
              {
                id: "both",
                title: "Soccer",
                start: "2026-11-22T18:00:00-07:00",
                end: "2026-11-22T19:00:00-07:00",
                allDay: false,
                color: "#5b8def",
                calendar: "Family",
                personId: "sam",
                personName: "Sam",
                personColor: "#e8590c",
                personFace: "initials",
                people: [
                  { id: "sam", name: "Sam", color: "#e8590c", face: "initials" },
                  { id: "alex", name: "Alex", color: "#1c7ed6", face: "initials" },
                ],
              },
              {
                id: "plain",
                title: "Pick up milk",
                start: "2026-11-22T19:00:00-07:00",
                end: "2026-11-22T19:30:00-07:00",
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
    const widget = { ...newWidget("calendarMonth", "m", { x: 0, y: 0 }), showDayDetails: true, showAvatars: true };
    const stop = calendarMonth(el, widget, ctx);
    await vi.advanceTimersByTimeAsync(0);

    el.querySelector<HTMLButtonElement>('.mo-day[data-date="2026-11-22"]')?.click();
    const rows = [...document.querySelectorAll(".mo-detail-event")];
    expect(rows).toHaveLength(3);
    expect([...rows[0]!.querySelectorAll(".cal-face")].map((face) => face.textContent)).toEqual(["SA"]);
    expect([...rows[1]!.querySelectorAll(".cal-face")].map((face) => face.textContent)).toEqual(["SA", "AL"]);
    expect(rows[1]!.querySelector(".mo-detail-source")?.textContent).toBe("Sam, Alex");
    expect(rows[2]!.querySelector(".cal-face")).toBeNull();
    expect(rows[0]!.querySelector(".mo-detail-body .mo-detail-name")?.textContent).toBe("Dentist");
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

  it("stays on November while Nov 22–28 is at the top, slides as Dec 1 rises to the top, and switches to January when Jan 1 reaches the top", async () => {
    // 2026-11-28 with 8 weeks (Nov 22–Jan 16) and scrollWeeks 3:
    // rowH = 100px, gap = 3px => clientHeight = 306px, step = 103px.
    // Row 0: Nov 22–28 (Nov)
    // Row 1: Nov 29–Dec 5 (Dec 1!)
    // Row 2..4: Dec 6–26 (Dec)
    // Row 5: Dec 27–Jan 2 (Jan 1!)
    const { daysEl, cur, next, stop } = await mountMonth("2026-11-28T12:00:00-07:00", { weeks: 8, scrollWeeks: 3 });
    Object.defineProperty(daysEl, "clientHeight", { configurable: true, get: () => 306 });
    const scrollTo = (y: number) => {
      daysEl.scrollTop = y;
      daysEl.dispatchEvent(new Event("scroll"));
    };
    const shiftOf = (el: HTMLElement | null) => parseFloat(el?.style.transform.match(/-?\d+(\.\d+)?/)?.[0] ?? "0");

    // At rest (0px): Nov 22–28 is at the top, Dec 1 is in row 2 — still November and sticky.
    scrollTo(0);
    expect(cur()?.textContent).toBe("November 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // First half of Row 0 scrolling off (40px, 60% of Row 0 left): November stays sticky.
    scrollTo(40);
    expect(cur()?.textContent).toBe("November 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // Second half of Row 0 scrolling off (60px -> 75px): November slides up proportionally as December slides in from below.
    scrollTo(60);
    const earlyShift = shiftOf(cur());
    scrollTo(75); // 25px left of 100px row => halfway through the 50px slide
    expect(cur()?.textContent).toBe("November 2026");
    expect(next()?.hidden).toBe(false);
    expect(next()?.textContent).toBe("December 2026");
    const midShift = shiftOf(cur());
    const nextShift = shiftOf(next());
    expect(midShift).toBeLessThan(earlyShift);
    expect(midShift).toBeCloseTo(-50, 1);
    expect(nextShift - midShift).toBeCloseTo(100, 1);

    // Row 1 (Dec 1) reaches the top row (103px): switches cleanly to sticky December.
    scrollTo(103);
    expect(cur()?.textContent).toBe("December 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // Through December (rows 2, 3, 4 at top = 206px, 309px, 412px): December stays sticky.
    for (const y of [206, 309, 412, 450]) {
      scrollTo(y);
      expect(cur()?.textContent).toBe("December 2026");
      expect(cur()?.style.transform).toBe("");
      expect(next()?.hidden).toBe(true);
    }

    // Second half of Row 4 (Dec 20–26) scrolling off (487px): December slides up as January 2027 slides in.
    scrollTo(487);
    expect(cur()?.textContent).toBe("December 2026");
    expect(next()?.hidden).toBe(false);
    expect(next()?.textContent).toBe("January 2027");
    expect(shiftOf(cur())).toBeCloseTo(-50, 1);

    // Row 5 (Jan 1) reaches the top row (515px): switches cleanly to sticky January 2027.
    scrollTo(515);
    expect(cur()?.textContent).toBe("January 2027");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);

    // Scrolling back to the top returns cleanly to sticky November.
    scrollTo(0);
    expect(cur()?.textContent).toBe("November 2026");
    expect(cur()?.style.transform).toBe("");
    expect(next()?.hidden).toBe(true);
    stop();
  });

  it("shows the next month immediately when the 1st is already in the top row, and works with weekends hidden", async () => {
    // 2026-11-29 (Sun): Row 0 is Nov 29–Dec 5, so Dec 1 is already in the top row.
    const decAtTop = await mountMonth("2026-11-29T12:00:00-07:00", { weeks: 8, scrollWeeks: 3 });
    expect(decAtTop.cur()?.textContent).toBe("December 2026");
    expect(decAtTop.next()?.hidden).toBe(true);
    decAtTop.stop();

    // With weekends hidden, Nov 1 (Sun) is dropped so Nov 2–6 starts November cleanly.
    const weekdaysOnly = [
      ["2026-10-26", "2026-10-27", "2026-10-28", "2026-10-29", "2026-10-30"],
      ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06"],
    ];
    expect(
      monthHeading(weekdaysOnly, [
        { top: 0, height: 100 },
        { top: 103, height: 100 },
      ]),
    ).toEqual({
      current: "2026-10",
      next: null,
      progress: 0,
    });
    expect(
      monthHeading(weekdaysOnly, [
        { top: -75, height: 100 },
        { top: 28, height: 100 },
      ]),
    ).toEqual({
      current: "2026-10",
      next: "2026-11",
      progress: 0.5,
    });
    expect(
      monthHeading(weekdaysOnly, [
        { top: -103, height: 100 },
        { top: 0, height: 100 },
      ]),
    ).toEqual({
      current: "2026-11",
      next: null,
      progress: 0,
    });
  });

  it("keeps a custom title fixed and snaps cleanly under reduced motion", async () => {
    const custom = await mountMonth("2026-11-28T12:00:00-07:00", { weeks: 8, scrollWeeks: 3, title: "Family Schedule" });
    expect(custom.el.querySelector(".mo-title")?.textContent).toBe("Family Schedule");
    expect(custom.cur()).toBeNull();
    custom.stop();

    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: true }) as MediaQueryList),
    );
    const reduced = await mountMonth("2026-11-28T12:00:00-07:00", { weeks: 8, scrollWeeks: 3 });
    Object.defineProperty(reduced.daysEl, "clientHeight", { configurable: true, get: () => 306 });
    reduced.daysEl.scrollTop = 65; // inside first half of slide band (progress < 0.5)
    reduced.daysEl.dispatchEvent(new Event("scroll"));
    expect(reduced.cur()?.textContent).toBe("November 2026");
    expect(reduced.cur()?.style.transform).toBe("");
    expect(reduced.next()?.hidden).toBe(true);

    reduced.daysEl.scrollTop = 85; // inside second half of slide band (progress >= 0.5)
    reduced.daysEl.dispatchEvent(new Event("scroll"));
    expect(reduced.cur()?.textContent).toBe("December 2026");
    expect(reduced.cur()?.style.transform).toBe("");
    expect(reduced.next()?.hidden).toBe(true);
    reduced.stop();
  });
});
