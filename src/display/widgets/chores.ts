import { activePeriod, PERIOD_LABELS, periodRank, type ChorePeriod } from "@/lib/chores";
import { minutesInZone } from "@/lib/config/time";
import type { ChoresData } from "@/lib/display/types";
import { initialsOf } from "@/lib/familyPeople";

import { imageUrl, refresh, sendExplained, subscribe } from "../api";
import { fill, h, keepFitted, shrinkToFit } from "../dom";
import { attachModal } from "../modal";
import { everyMinute } from "../ticker";
import type { Mount } from "./types";

// The chore chart (Melvin, 2026-11-21): a column for each kid with today's chores and the stars they've earned this
// week. A tap ticks a chore off at once, with a little star burst, and a second tap takes it back (a stray finger, or
// "I didn't really make my bed"). Other screens catch up within a minute.
// Periods and progress dots (Melvin, 2026-11-23: homescreens-style morning/afternoon/evening bands).

export const CHORES_EVERY = 60_000;

type Person = ChoresData["people"][number];
type ChoreRow = ChoresData["chores"][number];
type Item = { key: string; chore: ChoreRow; done: boolean };

/** The people a widget shows (none picked means everyone), each with today's chores in period then chart order. */
export function columns(data: ChoresData, personIds: string[], ticks: ReadonlyMap<string, boolean> = new Map()) {
  const chores = new Map(data.chores.map((c) => [c.id, c]));
  return data.people
    .filter((p) => personIds.length === 0 || personIds.includes(p.id))
    .map((p) => {
      let stars = p.stars;
      let available = p.available;
      const items = data.due
        .filter((d) => d.personId === p.id)
        .flatMap((d) => {
          const chore = chores.get(d.choreId);
          if (!chore) return [];
          const key = `${d.choreId}|${p.id}`;
          const done = ticks.get(key) ?? d.done;
          // A tick this screen hasn't heard back about yet already counts towards the stars.
          if (done !== d.done) {
            const delta = done ? chore.stars : -chore.stars;
            stars += delta;
            available += delta;
          }
          return [{ key, chore, done }];
        })
        .sort((a, b) => periodRank(a.chore.period) - periodRank(b.chore.period) || a.chore.name.localeCompare(b.chore.name));
      return { person: { ...p, stars: Math.max(0, stars), available: Math.max(0, available) } as Person, items };
    });
}

/** Group a person's items into period bands (empty bands omitted). */
export function bandsFor(items: Item[]): { period: ChorePeriod; items: Item[] }[] {
  const by = new Map<ChorePeriod, Item[]>();
  for (const item of items) {
    const list = by.get(item.chore.period) ?? [];
    list.push(item);
    by.set(item.chore.period, list);
  }
  return (["morning", "afternoon", "evening", "anytime"] as const)
    .filter((p) => (by.get(p)?.length ?? 0) > 0)
    .map((period) => ({ period, items: by.get(period)! }));
}

export const chores: Mount<"chores"> = (el, w, ctx) => {
  const root = h("div", { class: "w-chores" }, h("div", { class: "w-empty" }, "Loading chores…"));
  el.append(root);
  let data: ChoresData | null = null;
  let message = "";
  let messageTimer: number | undefined;
  const periodAt = (now: Date) => activePeriod(Math.floor(minutesInZone(now, ctx.timeZone) / 60));
  let active = periodAt(new Date());
  // Ticks made on this screen that the feed hasn't shown back yet (chore|person → done).
  const ticks = new Map<string, boolean>();

  const say = (text: string) => {
    message = text;
    draw();
    window.clearTimeout(messageTimer);
    if (text) messageTimer = window.setTimeout(() => say(""), 5000);
  };

  const celebrate = (key: string, stars: number, allDone: boolean) => {
    const item = root.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
    if (item) {
      const pop = h("span", { class: "ch-pop", "aria-hidden": "true" }, `+${stars} ⭐`);
      item.append(pop);
      window.setTimeout(() => pop.remove(), 1200);
    }
    const col = item?.closest<HTMLElement>(".ch-col");
    if (allDone && col) {
      const burst = h(
        "span",
        { class: "ch-burst", "aria-hidden": "true" },
        ...Array.from({ length: 8 }, (_, i) => h("i", { style: `--a:${i * 45}deg` }, "⭐")),
      );
      col.append(burst);
      window.setTimeout(() => burst.remove(), 1600);
    }
  };

  const withPin = (need: boolean, next: (pin?: string) => void) => {
    if (!need) return next();
    let entry = "";
    const pad = h("div", { class: "ch-pin" }, h("p", {}, "Enter PIN"));
    const keys = h("div", { class: "ch-pin-keys" });
    const done = () => {
      detach();
      pad.remove();
      next(entry.length === 4 ? entry : undefined);
    };
    const add = (d: string) => {
      if (entry.length >= 4) return;
      entry += d;
      if (entry.length === 4) done();
    };
    for (const d of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"]) {
      const b = h("button", { type: "button" }, d);
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (d === "⌫") entry = entry.slice(0, -1);
        else if (d === "OK") done();
        else add(d);
      });
      keys.append(b);
    }
    pad.append(keys);
    root.append(pad);
    const detach = attachModal(pad, () => {
      pad.remove();
      detach();
      next();
    });
  };

  const post = (body: Record<string, unknown>) => {
    void sendExplained("chores", body).then((err) => {
      if (err === null) refresh("chores");
      else say(err || "Couldn't save that. Try again in a moment.");
    });
  };

  const tap = (choreId: string, personId: string, done: boolean, stars: number) => {
    const key = `${choreId}|${personId}`;
    const needPin = Boolean(!done && data?.pinSet);
    withPin(needPin, (pin) => {
      if (needPin && !pin) return;
      ticks.set(key, done);
      draw();
      if (done) {
        const col = data ? columns(data, [personId], ticks)[0] : undefined;
        celebrate(key, stars, Boolean(col?.items.every((i) => i.done)));
      }
      const payload: Record<string, unknown> = { chore: choreId, person: personId, done };
      if (pin) payload.pin = pin;
      void sendExplained("chores", payload).then((err) => {
        if (err !== null) {
          ticks.delete(key);
          say(err || "Couldn't save that. Try again in a moment.");
        }
        refresh("chores");
      });
    });
  };

  const redeem = (rewardId: string, personId: string) => {
    withPin(Boolean(data?.pinSet), (pin) => {
      if (data?.pinSet && !pin) return;
      const payload: Record<string, unknown> = { redeem: rewardId, person: personId };
      if (pin) payload.pin = pin;
      post(payload);
    });
  };

  const avatar = (p: Person) => {
    const face = h("span", { class: "ch-avatar", "aria-hidden": "true" });
    if (p.face === "photo" && p.photo) face.append(h("img", { alt: "", src: imageUrl("avatar-photo", { i: p.photo }) }));
    else if (p.face === "initials") face.textContent = initialsOf(p.name);
    else face.textContent = p.emoji || p.name.slice(0, 1).toUpperCase();
    return face;
  };

  const itemRow = (p: Person, { key, chore, done }: Item) => {
    // Circles only when ticking is on — otherwise they look tappable (critique P2, 2026-11-24).
    const parts = [
      w.allowCheck ? h("span", { class: "ch-check", "aria-hidden": "true" }, done ? "✓" : "") : null,
      chore.emoji ? h("span", { class: "ch-emoji", "aria-hidden": "true" }, chore.emoji) : null,
      h("span", { class: "ch-title" }, chore.name),
      w.showStars ? h("span", { class: "ch-worth" }, "★".repeat(chore.stars)) : null,
    ];
    const cls = `ch-item${done ? " ch-done" : ""}`;
    if (!w.allowCheck) return h("li", { class: cls, "data-key": key }, ...parts);
    const b = h("button", { type: "button", class: "ch-btn", "aria-pressed": done ? "true" : "false" }, ...parts);
    b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      tap(chore.id, p.id, !done, chore.stars);
    });
    return h("li", { class: cls, "data-key": key }, b);
  };

  const dots = (items: Item[]) => {
    if (!items.length) return null;
    return h(
      "div",
      { class: "ch-dots", "aria-label": `${items.filter((i) => i.done).length} of ${items.length} done` },
      ...items.map((i) => h("i", { class: i.done ? "ch-dot ch-dot-on" : "ch-dot", "aria-hidden": "true" })),
    );
  };

  const progressRing = (items: Item[]) => {
    const n = items.length;
    const done = items.filter((i) => i.done).length;
    const pct = n ? Math.round((done / n) * 100) : 0;
    return h("div", { class: "ch-ring", style: `--pct:${pct}` }, h("span", { class: "ch-ring-label" }, n ? `${done}/${n}` : "0"));
  };

  function draw() {
    if (!data) return;
    const cols = columns(data, w.personIds, ticks);
    if (!cols.length) return fill(root, h("div", { class: "w-empty" }, "Add the kids and their chores under Settings › Chores."));
    const showBands = w.layout === "byPeriod";
    const showProgress = w.layout === "progress";
    const showRewards = w.layout === "rewards";

    fill(
      root,
      w.title ? h("div", { class: "w-label" }, w.title) : null,
      h(
        "div",
        { class: `ch-cols${showProgress ? " ch-cols-progress" : ""}${showRewards ? " ch-cols-rewards" : ""}`, style: `--n:${cols.length}` },
        ...cols.map(({ person: p, items }) => {
          const finished = items.length > 0 && items.every((i) => i.done);
          const body =
            showBands && items.length
              ? h(
                  "div",
                  { class: "ch-bands" },
                  ...bandsFor(items).map(({ period, items: band }) =>
                    h(
                      "section",
                      { class: `ch-band${period === active ? " ch-band-now" : ""}`, "data-period": period },
                      h("div", { class: "ch-band-label" }, PERIOD_LABELS[period]),
                      h("ul", { class: "ch-list" }, ...band.map((item) => itemRow(p, item))),
                    ),
                  ),
                )
              : items.length
                ? h("ul", { class: "ch-list" }, ...items.map((item) => itemRow(p, item)))
                : h("div", { class: "ch-free" }, "No chores today");

          return h(
            "section",
            { class: `ch-col${finished ? " ch-finished" : ""}`, style: `--kid:${p.color}` },
            h(
              "div",
              { class: "ch-head" },
              avatar(p),
              h("span", { class: "ch-name" }, p.name),
              w.showStars
                ? h(
                    "span",
                    { class: "ch-stars" },
                    `⭐ ${p.available}${p.goal ? ` / ${p.goal}` : ""}${p.available < p.stars ? ` (${p.stars} earned)` : ""}`,
                  )
                : null,
            ),
            showProgress ? progressRing(items) : dots(items),
            w.showStars && p.goal
              ? h("div", { class: "ch-bar" }, h("i", { style: `transform:scaleX(${Math.min(1, p.stars / p.goal)})` }))
              : null,
            showRewards
              ? h(
                  "div",
                  { class: "ch-reward-board" },
                  h("div", { class: "ch-reward-stars" }, `${p.available} stars to spend`),
                  h("div", { class: "ch-reward-left" }, `${items.filter((i) => !i.done).length} chores left today`),
                  body,
                )
              : body,
            finished && !showRewards ? h("div", { class: "ch-all" }, "All done! 🎉") : null,
            (w.allowCheck || showRewards) && data?.rewards.length
              ? h(
                  "div",
                  { class: "ch-rewards" },
                  ...data!.rewards.map((r) => {
                    const b = h(
                      "button",
                      {
                        type: "button",
                        class: "ch-redeem",
                        disabled: !w.allowCheck || p.available < r.starsCost ? "true" : undefined,
                      },
                      `${r.starsCost}⭐ ${r.name}`,
                    );
                    if (w.allowCheck)
                      b.addEventListener("click", (ev) => {
                        ev.stopPropagation();
                        redeem(r.id, p.id);
                      });
                    return b;
                  }),
                )
              : showRewards
                ? h("div", { class: "ch-free" }, "Add rewards under Settings › Chores.")
                : null,
          );
        }),
      ),
      message ? h("div", { class: "tk-msg" }, message) : null,
    );
    fit();
  }

  // Narrow columns step the whole chart's size down until every chore title fits its two lines without breaking a
  // word, and every kid's name shows in full ("Homework d" and "Ma…" on the wall, design review 2026-11-26).
  const clipped = (e: Element) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
  const fit = () => shrinkToFit(root, root, 13, () => [...root.querySelectorAll(".ch-title, .ch-name")].some(clipped));
  const stopFit = keepFitted(el, fit);

  const stopFeed = subscribe<ChoresData>("chores", CHORES_EVERY, (d) => {
    const dayChanged = data?.today !== d.today;
    data = d;
    // Forget ticks the feed now agrees with (and all of them on a new day).
    for (const [key, done] of ticks) {
      const row = d.due.find((x) => `${x.choreId}|${x.personId}` === key);
      if (dayChanged || !row || row.done === done) ticks.delete(key);
    }
    draw();
  });
  // The feed can stay unchanged across a period boundary. Update the highlight from the wall clock.
  const stopTick =
    w.layout === "byPeriod"
      ? everyMinute((now) => {
          const period = periodAt(now);
          if (period === active) return;
          active = period;
          for (const band of root.querySelectorAll<HTMLElement>(".ch-band"))
            band.classList.toggle("ch-band-now", band.dataset.period === active);
        })
      : undefined;
  return () => {
    stopFeed();
    stopTick?.();
    stopFit();
    window.clearTimeout(messageTimer);
  };
};
