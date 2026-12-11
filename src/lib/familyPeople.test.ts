import { describe, expect, it } from "vitest";

import { defaultConfig } from "./config/defaults";
import { configSchema } from "./config/schema";
import type { CalendarEvent } from "./display/types";
import { attachPeople, initialsOf } from "./familyPeople";
import { SCREEN_SAVER_OFF } from "./screenSaver";

const event = (calendarKey: string, calendar: string): CalendarEvent => ({
  id: calendarKey,
  title: "Dentist",
  start: "2026-12-10T16:00:00-07:00",
  end: "2026-12-10T17:00:00-07:00",
  allDay: false,
  color: "#1c7ed6",
  calendar,
  calendarKey,
});

describe("calendar people", () => {
  it("makes initials from a name", () => {
    expect(initialsOf("Sam")).toBe("SA");
    expect(initialsOf("Sam Lee")).toBe("SL");
    expect(initialsOf("  ")).toBe("?");
  });

  it("attaches the person assigned to a calendar", () => {
    const config = defaultConfig();
    config.familyPeople = {
      people: [{ id: "sam", name: "Sam Lee", color: "#2f9e44", face: "initials" }],
      familyPersonId: "sam",
    };
    config.integrations.google.calendars = [{ id: "sam@example.com", name: "Sam", color: "#1c7ed6", enabled: true, personId: "sam" }];
    const [google, family, other] = attachPeople(
      [event("g:sam@example.com", "Sam"), event("family", "Family"), event("g:other", "Other")],
      config,
    );
    expect(google).toMatchObject({ personId: "sam", personName: "Sam Lee", personColor: "#2f9e44", personFace: "initials" });
    expect(family?.personId).toBe("sam");
    expect(other?.personId).toBeUndefined();
  });

  it("fills calendar faces and the action bar on documents saved before they existed", () => {
    const old: Partial<ReturnType<typeof defaultConfig>> = defaultConfig();
    delete old.familyPeople;
    delete old.actionBar;
    delete old.viewPaging;
    const parsed = configSchema.parse(old);
    expect(parsed.familyPeople).toEqual({ people: [] });
    expect(parsed.actionBar).toEqual({ enabled: false, showViews: true, showDayNight: true });
    expect(parsed.viewPaging).toEqual({ enabled: false });
    expect(parsed.screenSaver).toEqual(SCREEN_SAVER_OFF);
  });
});
