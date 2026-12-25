import { describe, expect, it } from "vitest";

import { defaultConfig } from "./config/defaults";
import { configSchema } from "./config/schema";
import type { CalendarEvent } from "./display/types";
import { attachPeople, facesShown, forgetFamilyMember, initialsOf, personTag, taggedPeople, unifyFamilyMembers } from "./familyPeople";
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
  it("shows assigned faces unless that widget has had faces switched off", () => {
    expect(facesShown({})).toBe(true);
    expect(facesShown({ showAvatars: false })).toBe(true);
    expect(facesShown({ showAvatars: true })).toBe(true);
    expect(facesShown({ showAvatars: false, facesSet: true })).toBe(false);
    expect(facesShown({ showAvatars: true, facesSet: true })).toBe(true);
  });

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

  it("reads a person tag on a shared calendar and hides the tag in the title", () => {
    const people = [
      { id: "sam", name: "Sam Lee", color: "#2f9e44", face: "initials" as const },
      { id: "alex", name: "Alex", color: "#1c7ed6", face: "initials" as const },
    ];
    expect(personTag(people[0]!, people)).toBe("@Sam");
    expect(taggedPeople("Dentist @Sam", people)).toMatchObject({ title: "Dentist", people: [{ id: "sam" }] });
    expect(taggedPeople("@sam Dentist", people).people.map((p) => p.id)).toEqual(["sam"]);
    expect(taggedPeople("@Sam @Alex Soccer", people)).toMatchObject({ title: "Soccer", people: [{ id: "sam" }, { id: "alex" }] });
    expect(taggedPeople("Sam: Dentist", people)).toMatchObject({ title: "Dentist", people: [{ id: "sam" }] });
    expect(taggedPeople("Sam - Dentist", people).title).toBe("Dentist");
    expect(taggedPeople("@Sam: Dentist", people).title).toBe("Dentist");
    expect(taggedPeople("Sam's dentist", people)).toMatchObject({ title: "Sam's dentist", people: [] });
    expect(taggedPeople("Pick up Sam", people).people).toEqual([]);
    expect(taggedPeople("@Nobody Dentist", people)).toMatchObject({ title: "@Nobody Dentist", people: [] });
    expect(taggedPeople("mail@sam today", people).people).toEqual([]);

    const twins = [
      { id: "sam", name: "Sam Lee", color: "#2f9e44", face: "initials" as const },
      { id: "sam2", name: "Sam Ng", color: "#1c7ed6", face: "initials" as const },
    ];
    expect(personTag(twins[0]!, twins)).toBe("@SamLee");
    expect(taggedPeople("Dentist @Sam", twins).people).toEqual([]);
    expect(taggedPeople("Dentist @SamLee", twins).people.map((p) => p.id)).toEqual(["sam"]);
  });

  it("puts everyone on an event tagged @all", () => {
    const people = [
      { id: "sam", name: "Sam Lee", color: "#2f9e44", face: "initials" as const },
      { id: "alex", name: "Alex", color: "#1c7ed6", face: "initials" as const },
      { id: "allison", name: "Allison", color: "#e8590c", face: "initials" as const },
    ];
    const ids = (title: string) => taggedPeople(title, people).people.map((p) => p.id);
    expect(taggedPeople("Family dinner @all", people).title).toBe("Family dinner");
    expect(ids("Family dinner @all")).toEqual(["sam", "alex", "allison"]);
    expect(taggedPeople("@All: Beach day", people).title).toBe("Beach day");
    expect(ids("@Alex @ALL Beach day")).toEqual(["alex", "sam", "allison"]);
    expect(ids("Dentist @Allison")).toEqual(["allison"]);
    expect(ids("Fun for all")).toEqual([]);
    expect(ids("Camp @all-day")).toEqual([]);
    expect(ids("mail@all today")).toEqual([]);
    expect(taggedPeople("Dinner @all", [])).toEqual({ people: [], title: "Dinner @all" });

    const named = [...people, { id: "al", name: "All", color: "#1c7ed6", face: "initials" as const }];
    expect(taggedPeople("Dentist @all", named).people.map((p) => p.id)).toEqual(["al"]);

    const config = defaultConfig();
    config.familyPeople = { people };
    config.integrations.google.calendars = [{ id: "home", name: "Home", color: "#1c7ed6", enabled: true, personId: "alex" }];
    const [dinner] = attachPeople([{ ...event("g:home", "Home"), title: "Dinner @all" }], config);
    expect(dinner?.title).toBe("Dinner");
    expect(dinner?.people?.map((p) => p.id)).toEqual(["sam", "alex", "allison"]);
  });

  it("lets an event tag win over the person assigned to the calendar", () => {
    const config = defaultConfig();
    config.familyPeople = {
      people: [
        { id: "sam", name: "Sam", color: "#2f9e44", face: "initials" },
        { id: "alex", name: "Alex", color: "#1c7ed6", face: "initials" },
      ],
    };
    config.integrations.google.calendars = [{ id: "home", name: "Home", color: "#1c7ed6", enabled: true, personId: "alex" }];
    const [tagged, plain, shared] = attachPeople(
      [
        { ...event("g:home", "Home"), title: "Dentist @Sam" },
        { ...event("g:home", "Home"), title: "Sam's dentist" },
        { ...event("g:other", "Other"), title: "@Sam @Alex Soccer" },
      ],
      config,
    );
    expect(tagged).toMatchObject({ title: "Dentist", personId: "sam", personColor: "#2f9e44" });
    expect(tagged?.people?.map((p) => p.id)).toEqual(["sam"]);
    expect(plain).toMatchObject({ title: "Sam's dentist", personId: "alex" });
    expect(shared?.people?.map((p) => p.id)).toEqual(["sam", "alex"]);
    expect(shared?.title).toBe("Soccer");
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

  it("brings chore kids into the family roster and keeps their chart ids", () => {
    const config = defaultConfig();
    config.chores.people = [{ id: "ana", name: "Ana", emoji: "🦊", color: "#e8590c", goal: 10, face: "icon" }];
    config.chores.items = [
      { id: "bed", name: "Make the bed", emoji: "", stars: 1, days: [1], personIds: ["ana"], rotate: "none", period: "anytime" },
    ];
    unifyFamilyMembers(config);
    expect(config.familyPeople.people).toMatchObject([{ id: "ana", name: "Ana", doesChores: true, emoji: "🦊", goal: 10 }]);
    expect(config.chores.people).toMatchObject([{ id: "ana", name: "Ana", emoji: "🦊", goal: 10 }]);
  });

  it("joins a chore kid to a family member with the same name", () => {
    const config = defaultConfig();
    config.familyPeople.people = [{ id: "sam", name: "Sam", color: "#2f9e44", face: "initials", emoji: "", goal: 0, choreFace: "icon" }];
    config.chores.people = [{ id: "kid-sam", name: "Sam", emoji: "🐻", color: "#1c7ed6", goal: 4, face: "icon" }];
    config.chores.items = [
      { id: "bed", name: "Make the bed", emoji: "", stars: 1, days: [1], personIds: ["kid-sam"], rotate: "none", period: "anytime" },
    ];
    unifyFamilyMembers(config);
    expect(config.familyPeople.people).toHaveLength(1);
    expect(config.familyPeople.people[0]).toMatchObject({ id: "sam", doesChores: true, emoji: "🐻" });
    expect(config.chores.items[0]?.personIds).toEqual(["sam"]);
    expect(config.chores.people.map((p) => p.id)).toEqual(["sam"]);
  });

  it("removes a family member from calendars, task lists and chores", () => {
    const config = defaultConfig();
    config.familyPeople = {
      people: [{ id: "sam", name: "Sam", color: "#2f9e44", face: "initials", emoji: "", goal: 0, doesChores: true, choreFace: "icon" }],
      familyPersonId: "sam",
    };
    config.integrations.google.calendars = [{ id: "home", name: "Home", color: "#1c7ed6", enabled: true, personId: "sam" }];
    config.integrations.tasks.lists = [{ id: "g1", name: "Home", enabled: true, personId: "sam" }];
    config.chores.items = [
      { id: "bed", name: "Make the bed", emoji: "", stars: 1, days: [1], personIds: ["sam"], rotate: "none", period: "anytime" },
    ];
    forgetFamilyMember(config, "sam");
    expect(config.familyPeople.people).toEqual([]);
    expect(config.familyPeople.familyPersonId).toBeUndefined();
    expect(config.integrations.google.calendars[0]?.personId).toBeUndefined();
    expect(config.integrations.tasks.lists[0]?.personId).toBeUndefined();
    expect(config.chores.items).toEqual([]);
    expect(config.chores.people).toEqual([]);
  });
});
