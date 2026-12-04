import type { HaData, PresenceFeed } from "@/lib/display/types";

import { subscribe } from "../api";
import { fill, h } from "../dom";
import { fmt, isoDate, wallAmPm } from "../format";
import { HA_EVERY } from "./ha";
import type { Mount } from "./types";

// Who's home (Melvin, 2026-11-22): Home Assistant person and device tracker entities, from the same feed as the other
// tiles. Read only: a tap here does nothing. People sharing from the Everydaypane app join from /api/display/presence/
// (GPS places 2026-11-29; the home geofence with "left 2:10 PM" 2026-12-04). That feed is on the live long-poll, so
// someone walking in shows within a second or two; the minute timer is the fallback and keeps "Tue" honest at midnight.

/** Where someone is, as the wall says it. "home" and a presence sensor that's on count as home. */
export function presenceWhere(state: string): { home: boolean; where: string } {
  const s = state.toLowerCase();
  if (s === "home" || s === "on") return { home: true, where: "Home" };
  if (s === "not_home" || s === "off") return { home: false, where: "Away" };
  if (s === "unavailable" || s === "unknown" || s === "") return { home: false, where: "Unavailable" };
  return { home: false, where: state.charAt(0).toUpperCase() + state.slice(1).replace(/_/g, " ") };
}

/** "left 2:10 PM" today, "since Tue 5:42 PM" this week, "left Nov 28" before that. */
export function sinceLabel(home: boolean, since: number, now: number, timeZone: string, hour12: boolean): string {
  const verb = home ? "since" : "left";
  const at = new Date(since);
  const time = wallAmPm(fmt(timeZone, { hour: "numeric", minute: "2-digit", hour12 }).format(at));
  if (isoDate(at, timeZone) === isoDate(new Date(now), timeZone)) return `${verb} ${time}`;
  if (now - since < 6 * 86_400_000) return `${verb} ${fmt(timeZone, { weekday: "short" }).format(at)} ${time}`;
  return `${verb} ${fmt(timeZone, { month: "short", day: "numeric" }).format(at)}`;
}

/** Up to two letters for the round badge: "Melvin" → "M", "Mary Jo" → "MJ". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]!, words[1]!].map((w) => w.charAt(0)) : [words[0]?.charAt(0) ?? "?"];
  return letters.join("").toUpperCase();
}

const MOBILE_EVERY = 60_000;

export const presence: Mount<"presence"> = (el, w, ctx) => {
  const root = h("div", { class: "w-presence" }, h("div", { class: "w-empty" }, "Checking who's home…"));
  el.append(root);

  let ha: HaData | null = null;
  let mobile: PresenceFeed | null = null;
  const showApp = w.showApp !== false;

  const row = (name: string, home: boolean, where: string, since: number | null) =>
    h(
      "li",
      { class: `pr-row ${home ? "pr-home" : "pr-away"}` },
      h("span", { class: "pr-av", "aria-hidden": "true" }, initials(name)),
      h("span", { class: "pr-name" }, name),
      h(
        "span",
        { class: "pr-where" },
        where,
        since !== null && w.showTimes !== false
          ? h("span", { class: "pr-since" }, ` · ${sinceLabel(home, since, Date.now(), ctx.timeZone, ctx.hour12)}`)
          : null,
      ),
    );

  const paint = () => {
    const haRows =
      ha?.configured && w.entities.length
        ? w.entities.map((person) => {
            const entity = ha!.entities[person.entityId];
            const name = person.label.trim() || entity?.name || "Someone";
            if (!entity) return row(name, false, "Unknown", null);
            const where = presenceWhere(entity.state);
            return row(name, where.home, where.where, null);
          })
        : [];
    const appPeople = showApp ? (mobile?.members ?? []) : [];
    const rows = [...haRows, ...appPeople.map((m) => row(m.name, m.home, m.where, m.since))];
    if (!rows.length) {
      if ((w.entities.length > 0 && !ha) || (showApp && !mobile)) return fill(root, h("div", { class: "w-empty" }, "Checking who's home…"));
      const empty =
        w.entities.length > 0 && !ha?.configured
          ? "Set up Home Assistant under Settings, or turn on Share When I'm Home in the Everydaypane app."
          : showApp
            ? "Nobody is sharing yet. Turn on Share When I'm Home in the Everydaypane app."
            : "Pick people from Home Assistant for this widget.";
      return fill(root, h("div", { class: "w-empty" }, empty));
    }
    fill(root, h("div", { class: "w-label" }, w.title || "Who's Home"), h("ul", { class: "pr-list" }, ...rows));
  };

  const stops: (() => void)[] = [];
  if (w.entities.length)
    stops.push(
      subscribe<HaData>("ha", HA_EVERY, (d) => {
        ha = d;
        paint();
      }),
    );
  if (showApp)
    stops.push(
      subscribe<PresenceFeed>("presence", MOBILE_EVERY, (d) => {
        mobile = d;
        paint();
      }),
    );
  if (!stops.length) paint();

  return () => {
    for (const stop of stops) stop();
  };
};
