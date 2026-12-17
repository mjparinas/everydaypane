import "server-only";

import type { DashboardConfig } from "@/lib/config/schema";
import type { CalendarData } from "@/lib/display/types";
import { attachPeople } from "@/lib/familyPeople";
import { titleCase } from "@/lib/titleCase";

import { eventsInRange as familyEvents } from "./familyEvents";
import { calendarFeed, feedRange, GoogleDisconnected, sortEvents } from "./google";
import { icalEvents } from "./ical";
import { MicrosoftDisconnected, microsoftFeed } from "./microsoft";

// The one calendar feed displays read: Google's chosen calendars, calendar links, and family events from /family/. Each source fails on its own,
// so a school calendar that is down never hides the family's Google events, or the other way round.

export interface Feed {
  data: CalendarData;
  /** False when there is nothing to show from: Google isn't connected and no link is switched on. */
  connected: boolean;
  stale: boolean;
}

export async function combinedFeed(accountId: string, config: DashboardConfig, now = Date.now()): Promise<Feed> {
  const links = config.integrations.icals.filter((l) => l.enabled);
  const m365On = config.integrations.microsoft.calendars.some((c) => c.enabled);
  const timeZone = config.location.timeZone;
  const { from, to } = feedRange(now, timeZone);
  const [familySettled, googleSettled, m365Settled, ...icalSettled] = await Promise.allSettled([
    familyEvents(accountId, from, to, timeZone),
    calendarFeed(accountId, config, now),
    m365On ? microsoftFeed(accountId, config, now) : Promise.resolve(null),
    ...links.map((l) => icalEvents(accountId, l, from, to, timeZone, now)),
  ]);

  const family = familySettled.status === "fulfilled" ? familySettled.value : [];
  if (familySettled.status === "rejected") console.error("[calendar] family failed", familySettled.reason);

  let google: Awaited<ReturnType<typeof calendarFeed>> | null = null;
  let googleConnected = true;
  if (googleSettled.status === "fulfilled") google = googleSettled.value;
  else if (googleSettled.reason instanceof GoogleDisconnected) googleConnected = false;
  else if (!links.length && !family.length && !m365On) throw googleSettled.reason;
  else console.error("[calendar] Google failed", googleSettled.reason);

  let m365: Awaited<ReturnType<typeof microsoftFeed>> | null = null;
  if (m365On) {
    if (m365Settled.status === "fulfilled") m365 = m365Settled.value;
    else if (m365Settled.reason instanceof MicrosoftDisconnected) console.error("[calendar] Microsoft disconnected");
    else console.error("[calendar] Microsoft failed", m365Settled.reason);
  }

  if (!googleConnected && !m365 && !links.length && !family.length)
    return { data: { updatedAt: now, from: "", to: "", events: [] }, connected: false, stale: false };

  const linked = icalSettled.flatMap((r, i) => {
    if (r.status === "fulfilled") return r.value as Awaited<ReturnType<typeof icalEvents>>;
    console.error(`[calendar] link ${links[i]?.id} failed`, r.reason);
    return [];
  });
  if (!google && !m365 && icalSettled.every((r) => r.status === "rejected") && !family.length) {
    throw new Error("Every calendar failed");
  }
  return {
    data: {
      updatedAt: Math.max(google?.value.updatedAt ?? 0, m365?.value.updatedAt ?? 0, now),
      from,
      to,
      events: attachPeople(
        sortEvents([...(google?.value.events ?? []), ...(m365?.value.events ?? []), ...linked, ...family]).slice(0, 1000),
        config,
      ).map((e) => {
        const next = config.calendarTitleCase ? { ...e, title: titleCase(e.title) } : { ...e };
        delete next.taggedPersonIds;
        return next;
      }),
    },
    connected: true,
    stale: (google?.stale ?? false) || (m365?.stale ?? false),
  };
}
