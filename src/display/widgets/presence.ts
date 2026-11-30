import type { HaData } from "@/lib/display/types";

import { subscribe } from "../api";
import { fill, h } from "../dom";
import { HA_EVERY } from "./ha";
import type { Mount } from "./types";

// Who's home (Melvin, 2026-11-22): Home Assistant person and device tracker entities, from the same feed as the other
// tiles. Read only: a tap here does nothing. Phone GPS members join from /api/display/presence/ (Melvin, 2026-11-29).

/** Where someone is, as the wall says it. "home" and a presence sensor that's on count as home. */
export function presenceWhere(state: string): { home: boolean; where: string } {
  const s = state.toLowerCase();
  if (s === "home" || s === "on") return { home: true, where: "Home" };
  if (s === "not_home" || s === "off") return { home: false, where: "Away" };
  if (s === "unavailable" || s === "unknown" || s === "") return { home: false, where: "Unavailable" };
  return { home: false, where: state.charAt(0).toUpperCase() + state.slice(1).replace(/_/g, " ") };
}

type MobilePresence = {
  updatedAt: number;
  members: { name: string; home: boolean; where: string; updatedAt: number }[];
};

const MOBILE_EVERY = 60_000;

export const presence: Mount<"presence"> = (el, w) => {
  const root = h("div", { class: "w-presence" }, h("div", { class: "w-empty" }, "Checking who's home…"));
  el.append(root);

  let ha: HaData | null = null;
  let mobile: MobilePresence | null = null;

  const paint = () => {
    const haRows =
      ha && w.entities.length
        ? w.entities.map((person) => {
            const entity = ha!.entities[person.entityId];
            const name = person.label.trim() || entity?.name || "Someone";
            if (!entity) {
              return h(
                "li",
                { class: "pr-row pr-away" },
                h("span", { class: "pr-dot" }),
                h("span", { class: "pr-name" }, name),
                h("span", { class: "pr-where" }, "Unknown"),
              );
            }
            const where = presenceWhere(entity.state);
            return h(
              "li",
              { class: `pr-row ${where.home ? "pr-home" : "pr-away"}` },
              h("span", { class: "pr-dot" }),
              h("span", { class: "pr-name" }, name),
              h("span", { class: "pr-where" }, where.where),
            );
          })
        : [];

    const mobileRows = (mobile?.members ?? []).map((m) =>
      h(
        "li",
        { class: `pr-row ${m.home ? "pr-home" : "pr-away"}` },
        h("span", { class: "pr-dot" }),
        h("span", { class: "pr-name" }, m.name),
        h("span", { class: "pr-where" }, m.where),
      ),
    );

    const rows = [...haRows, ...mobileRows];
    if (!rows.length) {
      if (ha && !ha.configured && !mobile?.members.length) {
        return fill(
          root,
          h("div", { class: "w-empty" }, "Set up Home Assistant under Settings, or share location from the Everydaypane app."),
        );
      }
      if (w.entities.length === 0 && !mobile?.members.length) {
        return fill(root, h("div", { class: "w-empty" }, "Pick people for this widget, or share location from the app."));
      }
      if (!ha && !mobile) return fill(root, h("div", { class: "w-empty" }, "Checking who's home…"));
    }
    fill(root, h("div", { class: "w-label" }, w.title || "Who's home"), h("ul", { class: "pr-list" }, ...rows));
  };

  const stopHa = subscribe<HaData>("ha", HA_EVERY, (d) => {
    ha = d;
    paint();
  });
  const stopMobile = subscribe<MobilePresence>("presence", MOBILE_EVERY, (d) => {
    mobile = d;
    paint();
  });

  return () => {
    stopHa();
    stopMobile();
  };
};
