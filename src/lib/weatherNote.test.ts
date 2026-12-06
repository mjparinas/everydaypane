import { describe, expect, it } from "vitest";

import { EXTREME_MARGIN, NOTE_MIN_DAYS, SNOW_CM, weatherNote, type NoteDay } from "./weatherNote";

function days(n: number, tweak?: (d: NoteDay, i: number) => NoteDay): NoteDay[] {
  const start = Date.UTC(2025, 9, 1); // 1 Oct 2025
  const out: NoteDay[] = [];
  for (let i = 0; i < n; i++) {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const row: NoteDay = { date, max: 10, min: 2, snow: 0 };
    out.push(tweak ? tweak(row, i) : row);
  }
  return out;
}

describe("weatherNote", () => {
  it("needs a full three-month history before saying anything", () => {
    const list = days(NOTE_MIN_DAYS);
    const today = list.at(-1)!;
    today.snow = SNOW_CM;
    expect(weatherNote(list, today.date)).toBeUndefined();
  });

  it("names the first snow of the season", () => {
    const list = days(NOTE_MIN_DAYS + 1);
    const today = list.at(-1)!;
    today.snow = SNOW_CM;
    expect(weatherNote(list, today.date)).toBe("firstSnow");
  });

  it("skips a warm day that only ties the window", () => {
    const list = days(NOTE_MIN_DAYS + 1, (d, i) => (i === 0 ? { ...d, max: 20 } : d));
    const today = list.at(-1)!;
    today.max = 20;
    expect(weatherNote(list, today.date)).toBeUndefined();
  });

  it("names a clear warmest day", () => {
    const list = days(NOTE_MIN_DAYS + 1);
    const today = list.at(-1)!;
    today.max = 10 + EXTREME_MARGIN;
    expect(weatherNote(list, today.date)).toBe("warmest");
  });

  it("names a clear coldest night", () => {
    const list = days(NOTE_MIN_DAYS + 1);
    const today = list.at(-1)!;
    today.min = 2 - EXTREME_MARGIN;
    expect(weatherNote(list, today.date)).toBe("coldest");
  });

  it("lets first snow win over a temperature extreme", () => {
    const list = days(NOTE_MIN_DAYS + 1);
    const today = list.at(-1)!;
    today.snow = SNOW_CM;
    today.max = 10 + EXTREME_MARGIN;
    expect(weatherNote(list, today.date)).toBe("firstSnow");
  });
});
