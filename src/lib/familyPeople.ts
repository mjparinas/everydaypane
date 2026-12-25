import type { ChorePerson, DashboardConfig, FamilyPerson } from "./config/schema";
import type { CalendarEvent } from "./display/types";

export const MAX_FAMILY_PEOPLE = 12;
export const MAX_CHORE_PEOPLE = 8;

const foldName = (name: string) => name.trim().toLocaleLowerCase();

function choreFaceOf(person: FamilyPerson): ChorePerson["face"] {
  if (person.choreFace) return person.choreFace;
  if (person.face === "photo" && person.photo) return "photo";
  return person.emoji ? "icon" : "initials";
}

function asChorePerson(person: FamilyPerson): ChorePerson {
  return {
    id: person.id,
    name: person.name,
    emoji: person.emoji ?? "",
    color: person.color,
    goal: person.goal ?? 0,
    face: choreFaceOf(person),
    ...(person.photo ? { photo: person.photo } : {}),
  };
}

function copyKid(kid: ChorePerson): FamilyPerson {
  return {
    id: kid.id,
    name: kid.name.slice(0, 30),
    color: kid.color,
    face: kid.face === "photo" ? "photo" : "initials",
    emoji: kid.emoji,
    goal: kid.goal,
    doesChores: true,
    choreFace: kid.face,
    ...(kid.photo ? { photo: kid.photo } : {}),
  };
}

function remapChoreIds(config: DashboardConfig, idMap: Map<string, string>): void {
  if (![...idMap].some(([from, to]) => from !== to)) return;
  for (const item of config.chores.items) item.personIds = [...new Set(item.personIds.map((id) => idMap.get(id) ?? id))];
  for (const view of config.views) {
    for (const w of view.widgets) {
      if (w.type === "chores") w.personIds = [...new Set(w.personIds.map((id) => idMap.get(id) ?? id))];
    }
  }
}

/** Writes the chore chart's people from family members marked as doing chores. */
export function syncChorePeople(config: DashboardConfig): void {
  const fromMembers = config.familyPeople.people
    .filter((p) => p.doesChores === true)
    .slice(0, MAX_CHORE_PEOPLE)
    .map(asChorePerson);
  const known = new Set(config.familyPeople.people.map((p) => p.id));
  const leftover = config.familyPeople.people.length >= MAX_FAMILY_PEOPLE ? config.chores.people.filter((p) => !known.has(p.id)) : [];
  config.chores.people = [...fromMembers, ...leftover].slice(0, MAX_CHORE_PEOPLE);
}

/**
 * Brings older chore kids into the family roster, then keeps the chart in step with those members.
 * A kid with the same id or the same name as a family member is the same person.
 */
export function unifyFamilyMembers(config: DashboardConfig): void {
  const people = config.familyPeople.people;
  const idMap = new Map<string, string>();
  const choreIds = new Set(config.chores.people.map((p) => p.id));

  for (const kid of config.chores.people) {
    const sameId = people.find((p) => p.id === kid.id);
    if (sameId) {
      idMap.set(kid.id, sameId.id);
      if (sameId.doesChores === undefined) sameId.doesChores = true;
      if (!sameId.emoji && kid.emoji) sameId.emoji = kid.emoji;
      if (!sameId.goal && kid.goal) sameId.goal = kid.goal;
      if (!sameId.photo && kid.photo) sameId.photo = kid.photo;
      if (sameId.choreFace === "icon" && kid.face !== "icon") sameId.choreFace = kid.face;
      continue;
    }
    const sameName = people.find(
      (p) => foldName(p.name) === foldName(kid.name) && p.id !== kid.id && !choreIds.has(p.id) && p.doesChores !== true,
    );
    if (sameName) {
      idMap.set(kid.id, sameName.id);
      sameName.doesChores = true;
      if (!sameName.emoji && kid.emoji) sameName.emoji = kid.emoji;
      if (!sameName.goal && kid.goal) sameName.goal = kid.goal;
      if (!sameName.photo && kid.photo) sameName.photo = kid.photo;
      sameName.choreFace = kid.face;
      continue;
    }
    if (people.length < MAX_FAMILY_PEOPLE) {
      people.push(copyKid(kid));
      idMap.set(kid.id, kid.id);
    }
  }

  remapChoreIds(config, idMap);
  syncChorePeople(config);
}

/** Drops a removed family member from calendars, task lists and the chore chart. */
export function forgetFamilyMember(config: DashboardConfig, personId: string): void {
  config.familyPeople.people = config.familyPeople.people.filter((p) => p.id !== personId);
  if (config.familyPeople.familyPersonId === personId) delete config.familyPeople.familyPersonId;
  for (const cal of config.integrations.google.calendars) if (cal.personId === personId) delete cal.personId;
  for (const cal of config.integrations.microsoft.calendars) if (cal.personId === personId) delete cal.personId;
  for (const cal of config.integrations.icals) if (cal.personId === personId) delete cal.personId;
  for (const list of config.integrations.tasks.lists) if (list.personId === personId) delete list.personId;
  for (const list of config.integrations.microsoft.todoLists) if (list.personId === personId) delete list.personId;
  for (const list of config.integrations.todoist.lists) if (list.personId === personId) delete list.personId;
  for (const item of config.chores.items) item.personIds = item.personIds.filter((id) => id !== personId);
  config.chores.items = config.chores.items.filter((item) => item.personIds.length > 0);
  for (const view of config.views) {
    for (const w of view.widgets) if (w.type === "chores") w.personIds = w.personIds.filter((id) => id !== personId);
  }
  syncChorePeople(config);
}

// Calendar people (calendar-board inspired, 2026-12-10): each calendar can belong to a person, and the feed carries
// that person's name, colour and face so the wall can draw an avatar next to the event.

/** Faces show beside an assigned person's events unless that calendar widget has had faces switched off. */
export function facesShown(w: { showAvatars?: boolean; facesSet?: boolean }): boolean {
  if (w.facesSet === true) return w.showAvatars !== false;
  return true;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase();
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";
const compactName = (name: string) => name.replace(/\s+/g, "");
const fold = (value: string) => value.toLocaleLowerCase();

function firstNameCount(people: { name: string }[], name: string): number {
  const first = fold(firstName(name));
  return people.filter((p) => fold(firstName(p.name)) === first).length;
}

/** The tag that puts everyone in Family Members on an event (Melvin, 2026-12-25). */
export const EVERYONE_TAG = "@all";

/** The tag to type for this person. A shared first name uses the full name with spaces removed. */
export function personTag(person: { name: string }, people: { name: string }[]): string {
  const first = firstName(person.name);
  const tag = firstNameCount(people, person.name) > 1 ? compactName(person.name) : first;
  return `@${tag || compactName(person.name) || person.name}`;
}

function namesFor(person: FamilyPerson, people: FamilyPerson[]): string[] {
  const names = [person.name.trim(), compactName(person.name), personTag(person, people).slice(1)];
  if (firstNameCount(people, person.name) === 1) names.push(firstName(person.name));
  return [...new Set(names.filter(Boolean))].sort((a, b) => b.length - a.length);
}

function boundary(text: string, index: number): boolean {
  const ch = text[index];
  return ch === undefined || !/[\p{L}\p{N}'’-]/u.test(ch);
}

function matchName(text: string, at: number, names: string[]): string | null {
  const slice = text.slice(at);
  const folded = fold(slice);
  for (const name of names) {
    if (folded.startsWith(fold(name)) && boundary(text, at + name.length)) return name;
  }
  return null;
}

/** People tagged in an event title (everyone for @all, unless a member's own name is "All"), and the title with those tags removed. */
export function taggedPeople(title: string, people: FamilyPerson[]): { people: FamilyPerson[]; title: string } {
  if (!people.length) return { people: [], title };
  const found: FamilyPerson[] = [];
  const cuts: { start: number; end: number }[] = [];
  const candidates = people.map((person) => ({ person, names: namesFor(person, people) }));

  const add = (person: FamilyPerson) => {
    if (!found.some((p) => p.id === person.id)) found.push(person);
  };

  const leading = title.trimStart();
  const leadAt = title.length - leading.length;
  let lead: { person: FamilyPerson; length: number } | null = null;
  for (const { person, names } of candidates) {
    const hit = matchName(leading, 0, names);
    if (!hit) continue;
    const rest = leading.slice(hit.length).trimStart();
    if (!/^[:–—-]/.test(rest)) continue;
    if (!lead || hit.length > lead.length) lead = { person, length: hit.length };
  }
  if (lead) {
    const afterName = leading.slice(lead.length);
    const sep = afterName.length - afterName.trimStart().length;
    const mark = afterName.trimStart();
    const afterMark = mark.slice(1);
    const space = afterMark.length - afterMark.trimStart().length;
    cuts.push({ start: leadAt, end: leadAt + lead.length + sep + 1 + space });
    add(lead.person);
  }

  for (let i = 0; i < title.length; i++) {
    if (title[i] !== "@") continue;
    const prev = title[i - 1];
    if (prev && /[\p{L}\p{N}]/u.test(prev)) continue;
    let best: { person: FamilyPerson; length: number } | null = null;
    for (const { person, names } of candidates) {
      const hit = matchName(title, i + 1, names);
      if (hit && (!best || hit.length > best.length)) best = { person, length: hit.length };
    }
    if (!best) {
      const all = matchName(title, i, [EVERYONE_TAG]);
      if (!all) continue;
      cuts.push({ start: i, end: i + all.length });
      people.forEach(add);
      i += all.length - 1;
      continue;
    }
    cuts.push({ start: i, end: i + 1 + best.length });
    add(best.person);
    i += best.length;
  }

  if (!found.length) return { people: [], title };
  let cleaned = "";
  let cursor = 0;
  for (const cut of [...cuts].sort((a, b) => a.start - b.start)) {
    if (cut.start < cursor) continue;
    cleaned += title.slice(cursor, cut.start);
    cursor = cut.end;
  }
  cleaned += title.slice(cursor);
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  // "@all: Beach day" and "@Sam - Dentist" leave their separator behind.
  if (cuts.some((c) => c.start === leadAt)) cleaned = cleaned.replace(/^[:–—-]\s+/, "");
  return { people: found, title: cleaned || title };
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

function attachFaces(event: CalendarEvent, chosen: FamilyPerson[], title = event.title): CalendarEvent {
  const first = chosen[0];
  if (!first) return event;
  return {
    ...event,
    title,
    personId: first.id,
    personName: first.name,
    personColor: first.color,
    personFace: first.face,
    ...(first.photo ? { personPhoto: first.photo } : {}),
    people: chosen.map((person) => ({
      id: person.id,
      name: person.name,
      color: person.color,
      face: person.face,
      ...(person.photo ? { photo: person.photo } : {}),
    })),
  };
}

/** Adds the assigned person to each event. A tag on the event wins over the calendar's person. */
export function attachPeople(events: CalendarEvent[], config: DashboardConfig): CalendarEvent[] {
  const list = config.familyPeople.people;
  const people = new Map(list.map((p) => [p.id, p]));
  if (!people.size) return events;
  const owners = ownersOf(config);
  return events.map((event) => {
    const tagged = taggedPeople(event.title, list);
    const picked = (event.taggedPersonIds ?? []).map((id) => people.get(id)).filter((p): p is FamilyPerson => Boolean(p));
    const chosen: FamilyPerson[] = [];
    for (const person of [...picked, ...tagged.people]) if (!chosen.some((p) => p.id === person.id)) chosen.push(person);
    if (chosen.length) return attachFaces(event, chosen, tagged.title);
    const id = personIdFor(event, config, owners);
    const person = id ? people.get(id) : undefined;
    if (!person) return event;
    return attachFaces(event, [person]);
  });
}

export function avatarPhotoIds(config: DashboardConfig): Set<string> {
  const ids = new Set<string>();
  for (const p of config.familyPeople.people) if (p.photo) ids.add(p.photo);
  for (const p of config.chores.people) if (p.photo) ids.add(p.photo);
  return ids;
}
