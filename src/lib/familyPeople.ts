import type { DashboardConfig } from "./config/schema";
import type { CalendarEvent } from "./display/types";

// Calendar people (calendar-board inspired, 2026-12-10): each calendar can belong to a person, and the feed carries
// that person's name, colour and face so the wall can draw an avatar next to the event.

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
}

function ownersOf(config: DashboardConfig): Map<string, string> {
  const owners = new Map<string, string>();
  for (const c of config.integrations.google.calendars) if (c.personId) owners.set(`g:${c.id}`, c.personId);
  for (const c of config.integrations.microsoft.calendars) if (c.personId) owners.set(`m:${c.id}`, c.personId);
  for (const c of config.integrations.icals) if (c.personId) owners.set(`i:${c.id}`, c.personId);
  return owners;
}

function personIdFor(event: CalendarEvent, config: DashboardConfig, owners: Map<string, string>): string | undefined {
  if (event.calendarKey === "family") return config.familyPeople.familyPersonId;
  if (event.calendarKey) return owners.get(event.calendarKey);
  return undefined;
}

/** Adds the assigned person to each event. Events with no person stay as they are. */
export function attachPeople(events: CalendarEvent[], config: DashboardConfig): CalendarEvent[] {
  const people = new Map(config.familyPeople.people.map((p) => [p.id, p]));
  if (!people.size) return events;
  const owners = ownersOf(config);
  return events.map((event) => {
    const id = personIdFor(event, config, owners);
    const person = id ? people.get(id) : undefined;
    if (!person) return event;
    return {
      ...event,
      personId: person.id,
      personName: person.name,
      personColor: person.color,
      personFace: person.face,
      ...(person.photo ? { personPhoto: person.photo } : {}),
    };
  });
}

export function avatarPhotoIds(config: DashboardConfig): Set<string> {
  const ids = new Set<string>();
  for (const p of config.familyPeople.people) if (p.photo) ids.add(p.photo);
  for (const p of config.chores.people) if (p.photo) ids.add(p.photo);
  return ids;
}
