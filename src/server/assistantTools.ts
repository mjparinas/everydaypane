import "server-only";

import { z } from "zod";

import { addDays, localDate } from "@/lib/calendar";
import type { DashboardConfig } from "@/lib/config/schema";
import type { TaskListFeed, TaskProvider } from "@/lib/display/types";
import { tasksFlag, widgetFlag } from "@/lib/featureFlags";
import { MEAL_SLOTS } from "@/lib/meals";
import { zonedFormatter } from "@/lib/timeZone";

import type { AssistantSession } from "./assistantAuth";
import { combinedFeed } from "./calendars";
import { rateLimit } from "./db";
import { createFamilyEvent, familyEventRoom, hasFamilyEvent } from "./familyEvents";
import { featureOn, loadDisplayConfig } from "./featureFlags";
import { MEAL_MAX, mealsBetween, setMeal } from "./meals";
import { MESSAGE_COLOURS, postMessage } from "./messages";
import { pushLater, pushNewMessage } from "./push";
import { addShoppingItem, ITEM_MAX, listShopping, setShoppingDoneFromPhone } from "./shopping";
import { addTask, tasksFeed, updateTask } from "./tasks";
import { weather } from "./weather";

// What an assistant can do (Melvin, 2026-12-21): read the family's week, and add to the lists and calendar the phones
// already write to. Additions and ticks only: nothing here deletes, and nothing reaches who's home, cameras, smart
// devices, photos, settings or secrets. Message board notes aren't read back either, since anyone with the kitchen link
// can write one and an assistant would read it as part of the conversation.

/** A sentence for the assistant to pass on; not a protocol error. */
export class ToolError extends Error {}

export interface Tool {
  name: string;
  title: string;
  description: string;
  write: boolean;
  /** Can change something already there (a meal, a ticked item). */
  destructive?: boolean;
  input: z.ZodType;
  run: (args: never, who: AssistantSession) => Promise<unknown>;
}

function tool<S extends z.ZodType>(
  t: Omit<Tool, "input" | "run"> & { input: S; run: (args: z.infer<S>, who: AssistantSession) => Promise<unknown> },
): Tool {
  return t as unknown as Tool;
}

const date = z.iso.date().describe("YYYY-MM-DD in the household's time zone");
const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM")
  .describe("24-hour HH:MM in the household's time zone");

const settings = async (who: AssistantSession): Promise<DashboardConfig> => (await loadDisplayConfig(who.accountId)).config;

const today = (config: DashboardConfig) => localDate(Date.now(), config.location.timeZone);

/** The instant a wall clock in the household's zone reads this date and time. */
export function zonedInstant(day: string, time: string, timeZone: string): string {
  const format = zonedFormatter(timeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const wall = (at: number) => {
    const p = Object.fromEntries(format.formatToParts(at).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
    return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!);
  };
  const want = Date.parse(`${day}T${time}:00Z`);
  let at = want - (wall(want) - want);
  at -= wall(at) - want;
  return new Date(at).toISOString();
}

const timeOf = (iso: string, timeZone: string) =>
  zonedFormatter(timeZone, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(Date.parse(iso));

const weekday = (day: string) =>
  new Intl.DateTimeFormat("en-CA", { weekday: "long", timeZone: "UTC" }).format(Date.parse(`${day}T12:00:00Z`));

/** WMO weather codes as words (the wall draws the same codes as icons). */
export function skyWords(code: number): string {
  if (code === 0) return "Clear";
  if (code <= 2) return "Partly cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Showers";
  if (code <= 86) return "Snow showers";
  return "Thunderstorms";
}

const PROVIDERS: TaskProvider[] = ["google", "microsoft", "todoist"];

async function todoLists(who: AssistantSession, config: DashboardConfig): Promise<TaskListFeed[]> {
  if (!(await featureOn(widgetFlag("tasks")))) return [];
  const on = await Promise.all(PROVIDERS.map((p) => featureOn(tasksFlag(p))));
  const feed = (await tasksFeed(who.accountId, config)).value;
  return PROVIDERS.filter((p, i) => on[i] && feed[p].connected).flatMap((p) => feed[p].lists.map((l) => ({ ...l, provider: p })));
}

const listId = (l: { provider: TaskProvider; id: string }) => `${l.provider}:${l.id}`;

/** One part failing shows as unavailable rather than losing the whole answer. */
async function part<T>(label: string, load: () => Promise<T>, missing: string[]): Promise<T | null> {
  try {
    return await load();
  } catch (e) {
    console.error(`[assistants] ${label} failed`, e);
    missing.push(label);
    return null;
  }
}

const getWeek = tool({
  name: "get_week",
  title: "Read the Family's Week",
  write: false,
  description:
    "The household's calendar events, planned meals and weather for each day from a start date (today by default), plus the open shopping list, to-do lists and family members' names. Call this first: it gives today's date and time zone.",
  input: z.object({
    start: date.optional(),
    days: z.number().int().min(1).max(31).optional().describe("How many days, 1 to 31. Default 7."),
  }),
  run: async ({ start, days = 7 }, who) => {
    const config = await settings(who);
    const zone = config.location.timeZone;
    const now = today(config);
    const from = start ?? now;
    const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
    const missing: string[] = [];
    const [calendar, meals, sky, shopping, todos] = await Promise.all([
      part("calendar", () => combinedFeed(who.accountId, config), missing),
      part(
        "meals",
        async () =>
          (await featureOn(widgetFlag("meals")))
            ? mealsBetween(who.accountId, from, days)
            : ({} as Awaited<ReturnType<typeof mealsBetween>>),
        missing,
      ),
      part("weather", async () => (await weather(config)).value, missing),
      part("shopping", async () => ((await featureOn(widgetFlag("shopping"))) ? (await listShopping(who.accountId)).items : []), missing),
      part("todos", () => todoLists(who, config), missing),
    ]);
    const events = calendar?.data.events ?? [];
    const calendarTo = calendar?.data.to;
    return {
      today: now,
      weekday: weekday(now),
      timeZone: zone,
      you: who.person,
      familyMembers: config.familyPeople.people.map((p) => p.name),
      ...(calendarTo && dates.at(-1)! >= calendarTo ? { calendarOnlyLoadedUntil: calendarTo } : {}),
      ...(missing.length ? { unavailableRightNow: missing } : {}),
      days: dates.map((day) => {
        const forecast = sky?.days.find((d) => d.date === day);
        return {
          date: day,
          weekday: weekday(day),
          events: events
            .filter((e) =>
              e.allDay
                ? e.start <= day && e.end > day
                : localDate(Date.parse(e.start), zone) <= day && localDate(Date.parse(e.end) - 1, zone) >= day,
            )
            .map((e) => ({
              title: e.title,
              time: e.allDay ? "all day" : `${timeOf(e.start, zone)}–${timeOf(e.end, zone)}`,
              calendar: e.calendar,
              ...(e.location ? { location: e.location } : {}),
              ...(e.people?.length ? { people: e.people.map((p) => p.name) } : {}),
            })),
          meals: meals?.[day] ?? {},
          ...(forecast && sky
            ? {
                weather: {
                  sky: skyWords(forecast.code),
                  high: `${Math.round(forecast.max)}${sky.units.temp}`,
                  low: `${Math.round(forecast.min)}${sky.units.temp}`,
                  chanceOfPrecipitation: `${Math.round(forecast.precip)}%`,
                },
              }
            : {}),
        };
      }),
      shopping: (shopping ?? [])
        .filter((i) => !i.done)
        .map((i) => ({ id: i.id, name: i.text, aisle: i.category, ...(i.low ? { runningLow: true } : {}) })),
      todoLists: (todos ?? []).map((l) => ({
        id: listId(l),
        name: l.name,
        ...(l.personName ? { person: l.personName } : {}),
        tasks: l.tasks.map((t) => ({ id: t.id, title: t.title, ...(t.due ? { due: t.due } : {}) })),
      })),
    };
  },
});

const addEvents = tool({
  name: "add_events",
  title: "Add Calendar Events",
  write: true,
  description:
    "Adds events to the family calendar on the wall (the calendar called Family; Google, Microsoft and linked calendars are never changed). Leave startTime out for an all-day event. When the events come from a document or photo the person shared, list them and get a yes before adding.",
  input: z.object({
    events: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(120),
          date,
          startTime: clock.optional(),
          endTime: clock.optional().describe("Default: one hour after startTime"),
          endDate: date.optional().describe("Last day, for events over several days"),
          people: z.array(z.string().max(60)).max(12).optional().describe("Family members' names from get_week"),
        }),
      )
      .min(1)
      .max(30),
  }),
  run: async ({ events }, who) => {
    const config = await settings(who);
    const zone = config.location.timeZone;
    // A full calendar drops its oldest event for each new one, so an assistant never adds to a full one.
    let room = await familyEventRoom(who.accountId);
    const added: unknown[] = [];
    const skipped: unknown[] = [];
    for (const e of events) {
      const unknownPeople: string[] = [];
      const people = (e.people ?? []).flatMap((name) => {
        const person = config.familyPeople.people.find((p) => p.name.toLowerCase() === name.trim().toLowerCase());
        if (!person) unknownPeople.push(name);
        return person ? [person.id] : [];
      });
      const allDay = !e.startTime;
      const last = e.endDate ?? e.date;
      const start = allDay ? e.date : zonedInstant(e.date, e.startTime!, zone);
      const end = allDay
        ? addDays(last, 1)
        : e.endTime
          ? zonedInstant(last, e.endTime, zone)
          : new Date(Date.parse(zonedInstant(last, e.startTime!, zone)) + 3_600_000).toISOString();
      if (await hasFamilyEvent(who.accountId, e.title, start)) {
        skipped.push({ title: e.title, date: e.date, why: "Already on the family calendar" });
        continue;
      }
      if (room <= 0) {
        skipped.push({ title: e.title, date: e.date, why: "The family calendar is full. Delete some events first." });
        continue;
      }
      if (!(await rateLimit(`assistant-events:${who.accountId}`, 100, 86_400_000))) {
        skipped.push({ title: e.title, date: e.date, why: "That's 100 events today. Add the rest tomorrow." });
        continue;
      }
      const made = await createFamilyEvent(who.accountId, { title: e.title, start, end, allDay, people, createdBy: who.email });
      if (made === "invalid") {
        skipped.push({ title: e.title, date: e.date, why: "It would end before it starts" });
        continue;
      }
      room--;
      added.push({ title: e.title, date: e.date, ...(unknownPeople.length ? { notFamilyMembers: unknownPeople } : {}) });
    }
    return { added, ...(skipped.length ? { skipped } : {}), note: "Events can be edited or removed at everydaypane.com/family" };
  },
});

const planMeals = tool({
  name: "plan_meals",
  title: "Plan Meals",
  write: true,
  destructive: true,
  description:
    "Puts breakfast, lunch or dinner on the meal plan. A slot that already has something is left alone unless replace is true, which you should only set after the person agrees.",
  input: z.object({
    meals: z
      .array(z.object({ date, slot: z.enum(MEAL_SLOTS), text: z.string().trim().min(1).max(MEAL_MAX), replace: z.boolean().optional() }))
      .min(1)
      .max(42),
  }),
  run: async ({ meals }, who) => {
    if (!(await featureOn(widgetFlag("meals")))) throw new ToolError("Meal planning is switched off right now.");
    const config = await settings(who);
    const now = today(config);
    // Saving a meal clears plans 60 days older than it, so a date far ahead would take this month's with it.
    const last = addDays(now, 56);
    const planned: unknown[] = [];
    const kept: unknown[] = [];
    for (const m of meals) {
      if (m.date < now || m.date > last) {
        kept.push({ date: m.date, slot: m.slot, why: `Meals can be planned from ${now} to ${last}` });
        continue;
      }
      const already = (await mealsBetween(who.accountId, m.date, 1))[m.date]?.[m.slot];
      if (already && already !== m.text && !m.replace) {
        kept.push({ date: m.date, slot: m.slot, alreadyPlanned: already });
        continue;
      }
      await setMeal(who.accountId, { date: m.date, slot: m.slot, text: m.text, by: who.email });
      planned.push({ date: m.date, slot: m.slot, text: m.text, ...(already && already !== m.text ? { replaced: already } : {}) });
    }
    return { planned, ...(kept.length ? { notChanged: kept } : {}) };
  },
});

const addShopping = tool({
  name: "add_shopping",
  title: "Add to the Shopping List",
  write: true,
  description: "Adds items to the family shopping list. Items already on the list aren't added twice.",
  input: z.object({
    items: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(ITEM_MAX),
          runningLow: z.boolean().optional().describe("True when there's still some left"),
        }),
      )
      .min(1)
      .max(50),
  }),
  run: async ({ items }, who) => {
    if (!(await featureOn(widgetFlag("shopping")))) throw new ToolError("The shopping list is switched off right now.");
    const key = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
    const open = new Set((await listShopping(who.accountId)).items.filter((i) => !i.done).map((i) => key(i.text)));
    const added: string[] = [];
    const alreadyThere: string[] = [];
    for (const item of items) {
      if (open.has(key(item.name))) {
        alreadyThere.push(item.name);
        continue;
      }
      const result = await addShoppingItem(who.accountId, { text: item.name, by: who.email, low: item.runningLow });
      if (!result.ok) return { added, alreadyThere, stopped: "The list is full (100 items)." };
      open.add(key(item.name));
      added.push(item.name);
    }
    return { added, ...(alreadyThere.length ? { alreadyThere } : {}) };
  },
});

const addTodos = tool({
  name: "add_todos",
  title: "Add To-Dos",
  write: true,
  description:
    "Adds to-dos to one of the household's Google Tasks, Microsoft To Do or Todoist lists. Use a list id or name from get_week; it can be left out when there's only one list.",
  input: z.object({
    list: z.string().max(300).optional(),
    titles: z.array(z.string().trim().min(1).max(200)).min(1).max(30),
  }),
  run: async ({ list, titles }, who) => {
    const config = await settings(who);
    const lists = await todoLists(who, config);
    if (!lists.length)
      throw new ToolError("No to-do list is connected. An admin can connect one at everydaypane.com/household under Settings.");
    const want = list?.trim().toLowerCase();
    const picked = want
      ? lists.find((l) => listId(l).toLowerCase() === want || l.name.toLowerCase() === want)
      : lists.length === 1
        ? lists[0]
        : undefined;
    if (!picked) throw new ToolError(`Which list? The household has: ${lists.map((l) => l.name).join(", ")}.`);
    for (const title of titles) await addTask(who.accountId, config, picked.provider, picked.id, title);
    return { list: picked.name, added: titles };
  },
});

const tickOff = tool({
  name: "tick_off",
  title: "Tick Things Off",
  write: true,
  destructive: true,
  description: "Marks shopping items as bought or to-dos as done, using ids from get_week. Set done to false to put them back.",
  input: z.object({
    shoppingIds: z.array(z.string().max(64)).max(50).optional(),
    todos: z
      .array(z.object({ list: z.string().max(300), id: z.string().max(255) }))
      .max(30)
      .optional(),
    done: z.boolean().optional(),
  }),
  run: async ({ shoppingIds = [], todos = [], done = true }, who) => {
    const config = await settings(who);
    const notFound: string[] = [];
    let changed = 0;
    for (const id of shoppingIds) {
      if ((await setShoppingDoneFromPhone(who.accountId, { id, done })) === "ok") changed++;
      else notFound.push(id);
    }
    const lists = todos.length ? await todoLists(who, config) : [];
    for (const t of todos) {
      const list = lists.find((l) => listId(l) === t.list);
      if (list && (await updateTask(who.accountId, config, list.provider, list.id, t.id, { done })) === "ok") changed++;
      else notFound.push(t.id);
    }
    return { changed, ...(notFound.length ? { notFound } : {}) };
  },
});

const postNote = tool({
  name: "post_note",
  title: "Post a Note to the Wall",
  write: true,
  description:
    "Puts a short note on the family message board, where everyone in the kitchen can read it. It may also pop up on the wall and notify family phones, so only post when the person asks to.",
  input: z.object({
    text: z.string().trim().min(1).max(280),
    colour: z.enum(MESSAGE_COLOURS).optional(),
    expiresInHours: z.number().int().min(1).max(720).optional().describe("Leave out to keep it until someone removes it"),
  }),
  run: async ({ text, colour = "yellow", expiresInHours }, who) => {
    if (!(await featureOn(widgetFlag("messages")))) throw new ToolError("The message board is switched off right now.");
    if (!(await rateLimit(`message:${who.email}`, 30, 60 * 60_000))) throw new ToolError("That's a lot of notes. Try again later.");
    // Always signed by the person who connected the assistant, never a name it chooses.
    const message = await postMessage(who.accountId, {
      author: who.person,
      text,
      colour,
      expiresInHours: expiresInHours ?? null,
      postedBy: who.email,
    });
    pushLater(() => pushNewMessage(who.accountId, message));
    return { posted: text, from: who.person };
  },
});

export const TOOLS: Tool[] = [getWeek, addEvents, planMeals, addShopping, addTodos, tickOff, postNote];
