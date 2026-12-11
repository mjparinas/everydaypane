import { describe, expect, it } from "vitest";

import { DELETE, PATCH } from "@/app/api/family-events/[id]/route";
import { GET, POST } from "@/app/api/family-events/route";
import { defaultConfig } from "@/lib/config/defaults";
import { LEGACY_ACCOUNT_ID } from "@/server/accounts";
import { cookieFor, req, useTestServer } from "@/test/server";

import { combinedFeed } from "./calendars";
import { createFamilyEvent, eventsInRange, FAMILY_CALENDAR, toCalendar, validSpan } from "./familyEvents";

const event = {
  title: "Dentist",
  allDay: true,
  start: "2026-12-01",
  end: "2026-12-02",
};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("family events", () => {
  useTestServer();

  it("checks span rules", () => {
    expect(validSpan(true, "2026-12-01", "2026-12-02")).toBe(true);
    expect(validSpan(true, "2026-12-02", "2026-12-01")).toBe(false);
    expect(validSpan(false, "2026-12-01T10:00:00-08:00", "2026-12-01T11:00:00-08:00")).toBe(true);
  });

  it("lets family post and read events without emails", async () => {
    const kid = await cookieFor("kid@example.com");
    const posted = await POST(req("/api/family-events/", { method: "POST", body: JSON.stringify(event), headers: { cookie: kid } }));
    expect(posted.status).toBe(201);
    const listed = await GET(req("/api/family-events/", { headers: { cookie: kid } }));
    const body = (await listed.json()) as { events: { title: string; mine: boolean }[] };
    expect(body.events.map((e) => [e.title, e.mine])).toEqual([["Dentist", true]]);
    expect(JSON.stringify(body)).not.toContain("@example.com");
  });

  it("keeps people picked on a family event", async () => {
    const created = await createFamilyEvent(LEGACY_ACCOUNT_ID, {
      ...event,
      title: "Practice",
      people: ["sam", "alex"],
      createdBy: "kid@example.com",
    });
    expect(created).toMatchObject({ people: ["sam", "alex"] });
    if (created === "invalid") return;
    expect(toCalendar(created).taggedPersonIds).toEqual(["sam", "alex"]);
  });

  it("merges into the calendar feed as Family", async () => {
    await createFamilyEvent(LEGACY_ACCOUNT_ID, { ...event, createdBy: "kid@example.com" });
    const feed = await combinedFeed(LEGACY_ACCOUNT_ID, defaultConfig());
    const got = feed.data.events.find((e) => e.title === "Dentist");
    expect(got).toMatchObject({ calendar: FAMILY_CALENDAR, color: "#5b8def", allDay: true });
    expect(feed.connected).toBe(true);
  });

  it("shows titles in title case unless switched off", async () => {
    await createFamilyEvent(LEGACY_ACCOUNT_ID, { ...event, title: "pick up sam from BC place", createdBy: "kid@example.com" });
    const on = await combinedFeed(LEGACY_ACCOUNT_ID, defaultConfig());
    expect(on.data.events.map((e) => e.title)).toContain("Pick Up Sam from BC Place");
    const off = await combinedFeed(LEGACY_ACCOUNT_ID, { ...defaultConfig(), calendarTitleCase: false });
    expect(off.data.events.map((e) => e.title)).toContain("pick up sam from BC place");
  });

  it("limits delete to the author or an admin", async () => {
    const kid = await cookieFor("kid@example.com");
    const admin = await cookieFor("admin@example.com");
    const created = await createFamilyEvent(LEGACY_ACCOUNT_ID, { ...event, title: "Soccer", createdBy: "admin@example.com" });
    expect(created).not.toBe("invalid");
    if (created === "invalid") return;
    expect((await DELETE(req("/", { method: "DELETE", headers: { cookie: kid } }), ctx(created.id))).status).toBe(403);
    expect((await DELETE(req("/", { method: "DELETE", headers: { cookie: admin } }), ctx(created.id))).status).toBe(200);
  });

  it("can update an event", async () => {
    const kid = await cookieFor("kid@example.com");
    const created = await createFamilyEvent(LEGACY_ACCOUNT_ID, { ...event, createdBy: "kid@example.com" });
    if (created === "invalid") throw new Error("bad event");
    const r = await PATCH(
      req("/", {
        method: "PATCH",
        body: JSON.stringify({ ...event, title: "Dentist check-up" }),
        headers: { cookie: kid },
      }),
      ctx(created.id),
    );
    expect(r.status).toBe(200);
    const rows = await eventsInRange(LEGACY_ACCOUNT_ID, "2026-11-01", "2027-01-01", "America/Vancouver");
    expect(rows[0]?.title).toBe("Dentist check-up");
    expect(toCalendar(created).id).toMatch(/^family:/);
  });

  it("uses local dates and exclusive ends for timed and all-day events", async () => {
    const save = (title: string, start: string, end: string, allDay: boolean) =>
      createFamilyEvent(LEGACY_ACCOUNT_ID, { title, start, end, allDay, createdBy: "kid@example.com" });
    await save("Ends at the start", "2026-11-30T23:00:00-07:00", "2026-12-01T00:00:00-07:00", false);
    await save("Late on Dec 1", "2026-12-02T05:00:00.000Z", "2026-12-02T06:00:00.000Z", false);
    await save("All day Dec 1", "2026-12-01", "2026-12-02", true);
    await save("All day Dec 2", "2026-12-02", "2026-12-03", true);
    const rows = await eventsInRange(LEGACY_ACCOUNT_ID, "2026-12-01", "2026-12-02", "America/Vancouver");
    expect(rows.map((row) => row.title)).toEqual(["All day Dec 1", "Late on Dec 1"]);
  });
});
