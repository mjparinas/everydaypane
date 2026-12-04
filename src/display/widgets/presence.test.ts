// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { initials, presenceWhere, sinceLabel } from "./presence";

describe("who's home", () => {
  it("treats home and an on sensor as home, and says where someone else is", () => {
    expect(presenceWhere("home")).toEqual({ home: true, where: "Home" });
    expect(presenceWhere("on")).toEqual({ home: true, where: "Home" });
    expect(presenceWhere("not_home")).toEqual({ home: false, where: "Away" });
    expect(presenceWhere("off")).toEqual({ home: false, where: "Away" });
    expect(presenceWhere("Work")).toEqual({ home: false, where: "Work" });
    expect(presenceWhere("unavailable")).toEqual({ home: false, where: "Unavailable" });
  });

  it("says when someone left or got back: a time today, a weekday this week, a date before that", () => {
    const tz = "America/Vancouver";
    const now = Date.parse("2026-12-04T23:00:00Z"); // Friday 4:00 PM in Langley
    expect(sinceLabel(false, Date.parse("2026-12-04T21:10:00Z"), now, tz, true)).toBe("left 2:10 PM");
    expect(sinceLabel(true, Date.parse("2026-12-04T15:05:00Z"), now, tz, true)).toBe("since 8:05 AM");
    expect(sinceLabel(true, Date.parse("2026-12-01T01:42:00Z"), now, tz, true)).toBe("since Mon 6:42 PM");
    expect(sinceLabel(false, Date.parse("2026-11-20T18:00:00Z"), now, tz, true)).toBe("left Nov 20");
    expect(sinceLabel(false, Date.parse("2026-12-04T21:10:00Z"), now, tz, false)).toBe("left 14:10");
  });

  it("puts one or two initials on each badge", () => {
    expect(initials("Melvin")).toBe("M");
    expect(initials("mary jo")).toBe("MJ");
    expect(initials("  ")).toBe("?");
  });
});
