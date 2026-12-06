import { describe, expect, it } from "vitest";

import { upcoming } from "./SeasonalCountdown";

describe("upcoming", () => {
  it("counts whole days to the next holidays, soonest first", () => {
    const list = upcoming(new Date(2026, 11, 6, 8, 24));
    expect(list.map((d) => [d.name, d.days])).toEqual([
      ["Christmas", 19],
      ["New Year's Day", 26],
      ["Valentine's Day", 70],
    ]);
  });

  it("counts a holiday that's today as 0 and rolls past ones to next year", () => {
    const list = upcoming(new Date(2026, 11, 25, 23, 59), 2);
    expect(list[0]).toMatchObject({ name: "Christmas", days: 0 });
    expect(list[1]).toMatchObject({ name: "New Year's Day", days: 7 });
  });

  it("isn't thrown off by a daylight-time change", () => {
    expect(upcoming(new Date(2027, 2, 1), 1)[0]).toMatchObject({ name: "Canada Day", days: 122 });
  });
});
