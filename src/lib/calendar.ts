import type { CalendarEvent } from "@/lib/display/types";
import { zonedFormatter, type ZonedFormatter } from "@/lib/timeZone";

// Date arithmetic for the schedule and month widgets. Plain functions on YYYY-MM-DD strings, shared by the display
// and the tests; no libraries, so the display bundle stays small. Events are placed by the dashboard's time zone.

const DAY = 86_400_000;
const dtf = new Map<string, ZonedFormatter>();
function fmt(timeZone: string, opts: Intl.DateTimeFormatOptions): ZonedFormatter {
  const key = timeZone + JSON.stringify(opts);
  let f = dtf.get(key);
  if (!f) {
    f = zonedFormatter(timeZone, opts);
    dtf.set(key, f);
  }
  return f;
}

export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** The local date (YYYY-MM-DD) of a moment, in a zone. */
export const localDate = (ms: number, timeZone: string) => fmt(timeZone, { year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);

/**
 * Epoch ms of local midnight for a YYYY-MM-DD calendar date in `timeZone`.
 * Used when comparing stamped times (chore redemptions) to local week windows.
 */
export function localDayStart(date: string, timeZone: string): number {
  const utcMidnight = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(utcMidnight)) return NaN;
  // Walk minute-by-minute across the possible offset range until this local day begins.
  for (let offset = -14 * 60 * 60_000; offset <= 14 * 60 * 60_000; offset += 60_000) {
    const ms = utcMidnight + offset;
    if (localDate(ms, timeZone) === date && localDate(ms - 1, timeZone) !== date) return ms;
  }
  return utcMidnight;
}

/** Every local date an event touches (an all-day event's end date is exclusive, as Google sends it). */
export function eventDays(e: CalendarEvent, timeZone: string): string[] {
  let first: string;
  let last: string;
  if (e.allDay) {
    first = e.start.slice(0, 10);
    last = addDays(e.end.slice(0, 10), -1);
  } else {
    const s = Date.parse(e.start);
    const en = Date.parse(e.end);
    first = localDate(s, timeZone);
    // An event ending at midnight belongs to the day before.
    last = localDate(Math.max(s, en - 1), timeZone);
  }
  if (last < first) last = first;
  const days: string[] = [];
  for (let d = first; d <= last && days.length < 62; d = addDays(d, 1)) days.push(d);
  return days;
}

/**
 * Events on each local date: all-day first, then by start time. Sorted here rather than trusted from the feed, because
 * Google, calendar links and family events are merged and a day read "4 PM" before "3 PM" (design review, 2026-11-26).
 */
export function byDay(events: CalendarEvent[], timeZone: string): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  for (const e of events) {
    for (const d of eventDays(e, timeZone)) {
      const list = map.get(d);
      if (list) list.push(e);
      else map.set(d, [e]);
    }
  }
  const at = (e: CalendarEvent) => (e.allDay ? 0 : Date.parse(e.start) || 0);
  for (const list of map.values()) list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || at(a) - at(b));
  return map;
}

/** The weeks of a month grid: whole weeks from the one holding the 1st to the one holding the last day. */
export function monthGrid(today: string, weekStartsOn: 0 | 1): string[][] {
  const first = `${today.slice(0, 8)}01`;
  const dow = new Date(`${first}T00:00:00Z`).getUTCDay();
  let d = addDays(first, -((dow - weekStartsOn + 7) % 7));
  const month = today.slice(0, 7);
  const weeks: string[][] = [];
  while (weeks.length < 6) {
    const week: string[] = [];
    for (let i = 0; i < 7; i++, d = addDays(d, 1)) week.push(d);
    weeks.push(week);
    if (d.slice(0, 7) !== month) break;
  }
  return weeks;
}

/** `count` whole weeks starting with the one that holds today. */
export function weeksFrom(today: string, weekStartsOn: 0 | 1, count: number): string[][] {
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const start = addDays(today, -((dow - weekStartsOn + 7) % 7));
  return Array.from({ length: count }, (_, wk) => Array.from({ length: 7 }, (_, i) => addDays(start, wk * 7 + i)));
}

/** True for Saturday and Sunday. */
export const isWeekend = (date: string): boolean => {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return dow === 0 || dow === 6;
};

/** "Today", "Tomorrow" or "Wed, Nov 19". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  return fmt("UTC", { weekday: "short", month: "short", day: "numeric" }).format(Date.parse(`${date}T12:00:00Z`));
}

/** An event's time on a given day: "All day", "9:30 AM", "Until 11 AM" or "From 8 PM" for events crossing midnight. */
export function eventTime(e: CalendarEvent, date: string, timeZone: string, hour12: boolean): string {
  if (e.allDay) return "All day";
  const time = (ms: number) => {
    const parts = fmt(timeZone, { hour: "numeric", minute: "2-digit", hour12 }).formatToParts(ms);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const hm = get("minute") === "00" && hour12 ? get("hour") : `${get("hour")}:${get("minute")}`;
    const ap = get("dayPeriod").replace(/\./g, "").toUpperCase();
    return hour12 && ap ? `${hm} ${ap}` : hm;
  };
  const s = Date.parse(e.start);
  const en = Date.parse(e.end);
  const startsToday = localDate(s, timeZone) === date;
  const endsToday = localDate(Math.max(s, en - 1), timeZone) === date;
  if (startsToday) return time(s);
  if (endsToday) return `Until ${time(en)}`;
  return "All day";
}
