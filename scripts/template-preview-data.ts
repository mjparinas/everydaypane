import { readFileSync } from "node:fs";
import { join } from "node:path";

import { defaultConfig } from "../src/lib/config/defaults";
import type { Widget, WidgetType } from "../src/lib/config/schema";
import { VIEW_TEMPLATES } from "../src/lib/config/templates";
import { BUILT_IN_THEMES } from "../src/lib/config/themes";
import { newWidget, WIDGET_TYPES, WIDGETS } from "../src/lib/config/widgets";
import { displayPayload } from "../src/lib/display/payload";
import type { DisplayPayload } from "../src/lib/display/types";
import { SCHOOL_PRESETS } from "../src/lib/schoolCalendar";

// Bundled by scripts/render-template-previews.mjs. Builds a DisplayPayload per starter template and per widget
// type, and loads the shared sample feeds so Playwright can screenshot the real display widgets (not a CSS mock).

// Resolved from cwd (the repo root) because this file is bundled into node_modules/.cache/.
const samples = join(process.cwd(), "scripts", "template-samples");

export const FIXED_NOW = Date.parse("2026-11-23T15:42:00-07:00");
export const FIXED_NOW_ISO = "2026-11-23T15:42:00-07:00";

function loadJson<T>(name: string): T {
  return JSON.parse(readFileSync(join(samples, name), "utf8")) as T;
}

export const SAMPLE_FEEDS: Record<string, unknown> = {
  calendar: loadJson("calendar.json"),
  weather: loadJson("weather.json"),
  air: loadJson("air.json"),
  photos: loadJson("photos.json"),
  messages: loadJson("messages.json"),
  meals: loadJson("meals.json"),
  shopping: loadJson("shopping.json"),
  chores: loadJson("chores.json"),
  tasks: loadJson("tasks.json"),
  school: loadJson("school.json"),
  "school-days": loadJson("school-days.json"),
  ha: loadJson("ha.json"),
  presence: loadJson("presence.json"),
  transit: loadJson("transit.json"),
  commute: loadJson("commute.json"),
  ferries: loadJson("ferries.json"),
  drivebc: loadJson("drivebc.json"),
  border: loadJson("border.json"),
  gas: loadJson("gas.json"),
  sports: loadJson("sports.json"),
  garbage: loadJson("garbage.json"),
  alerts: loadJson("alerts.json"),
  tides: loadJson("tides.json"),
  snow: loadJson("snow.json"),
  aurora: loadJson("aurora.json"),
  "on-this-day": loadJson("on-this-day.json"),
  brief: loadJson("brief.json"),
  quotes: loadJson("quotes.json"),
  radar: loadJson("radar.json"),
  wildfires: loadJson("wildfires.json"),
  tempest: loadJson("tempest.json"),
  airthings: loadJson("airthings.json"),
  laundry: loadJson("laundry.json"),
  rivers: loadJson("rivers.json"),
  rachio: loadJson("rachio.json"),
  blueriiot: loadJson("blueriiot.json"),
  ecoflow: loadJson("ecoflow.json"),
  "weather-underground": loadJson("weather-underground.json"),
  unifi: loadJson("unifi.json"),
  menus: loadJson("menus.json"),
  packages: loadJson("packages.json"),
  stocks: loadJson("stocks.json"),
  crypto: loadJson("crypto.json"),
  fx: loadJson("fx.json"),
  ynab: loadJson("ynab.json"),
  fitbit: loadJson("fitbit.json"),
  oura: loadJson("oura.json"),
  "email-count": loadJson("email-count.json"),
  rss: loadJson("rss.json"),
  trello: loadJson("trello.json"),
  slack: loadJson("slack.json"),
  airports: loadJson("airports.json"),
  whiteboard: loadJson("whiteboard.json"),
};

const christmas = { id: "christmas", name: "Christmas", date: "2026-12-25", emoji: "🎄", kind: "holiday" as const, yearly: true };
const newYear = { id: "new-year", name: "New Year's Day", date: "2027-01-01", emoji: "🎆", kind: "holiday" as const, yearly: true };
const halloween = { id: "halloween", name: "Halloween", date: "2027-10-31", emoji: "🎃", kind: "holiday" as const, yearly: true };
// Birthdays and anniversaries with a photo each (2026-11-26), so the features sample shows the photo circles and the
// age or years, and Sam's birthday is the sample's day so the tile leads with it. The photos are the template samples, served by the preview server's countdown-photo route.
const samBirthday = {
  id: "sam-bday",
  name: "Sam",
  date: "2018-11-23",
  emoji: "🎂",
  kind: "birthday" as const,
  yearly: true,
  photo: "kids-soccer",
};
const anniversary = {
  id: "anniversary",
  name: "Mom & Dad",
  date: "2011-12-04",
  emoji: "💍",
  kind: "anniversary" as const,
  yearly: true,
  photo: "family-kitchen",
};

/** Widgets that need demo entity / stop wiring so empty settings don't blank the screenshot. */
export function withDemoBindings(widget: Widget): Widget {
  switch (widget.type) {
    case "presence":
      // People sharing from the Everydaypane app (presence.json), the way most households will set it up.
      return { ...widget, entities: [], showApp: true, showTimes: true };
    case "haEntity":
      if (widget.control === "climate" || widget.title === "Thermostat") {
        return { ...widget, entityId: "climate.house", control: "climate", title: widget.title || "Thermostat" };
      }
      return { ...widget, entityId: "light.kitchen", control: "light", title: widget.title || "Kitchen" };
    case "drivebc":
      return {
        ...widget,
        cameras: [
          { id: "292", name: "Port Mann Bridge - W" },
          { id: "904", name: "Hwy 1 at 176 Street - W" },
        ],
      };
    case "camera":
      return { ...widget, entityId: "camera.front_door" };
    case "media":
      return { ...widget, provider: "homeAssistant", entityId: "media_player.kitchen" };
    case "transit":
      return {
        ...widget,
        stops: [
          { id: "6099", code: "6099", name: "Langley Centre" },
          { id: "6103", code: "6103", name: "200 St @ 64 Ave" },
        ],
      };
    case "wifiQr":
      return { ...widget, ssid: "MapleStreetWiFi", password: "come-on-in-2026", showPassword: true, encryption: "WPA" };
    case "sports":
      return { ...widget, teamIds: widget.teamIds.length ? widget.teamIds : ["canucks", "whitecaps"] };
    case "countdown":
      return {
        ...widget,
        events: widget.events.length ? widget.events : [samBirthday, anniversary, christmas, newYear, halloween],
        count: widget.events.length ? widget.count : 3,
      };
    case "packages":
      return {
        ...widget,
        packages: widget.packages.length
          ? widget.packages
          : [
              { id: "pkg-lego", carrier: "ups" as const, trackingNumber: "1Z999AA10123456784", label: "Lego set" },
              { id: "pkg-books", carrier: "canadaPost" as const, trackingNumber: "1234567890123456", label: "Library holds" },
              { id: "pkg-shoes", carrier: "fedex" as const, trackingNumber: "794612345678", label: "Running shoes" },
            ],
        showDelivered: false,
      };
    case "menus":
      return { ...widget, school: widget.school || "douglas-park-elementary", days: 2, slots: ["breakfast", "lunch"] };
    case "rss":
      return {
        ...widget,
        feeds: widget.feeds.length ? widget.feeds : [{ id: "cbc", name: "CBC", url: "https://example.com/cbc.rss" }],
      };
    case "note":
      return { ...widget, text: widget.text && widget.text !== "Have a great day!" ? widget.text : "Door code 4821\nBiscuit eats at 5 PM" };
    case "youtube":
      return { ...widget, videoId: widget.videoId || "dQw4w9WgXcQ", mode: "video" };
    case "vimeo":
      return { ...widget, videoId: widget.videoId || "148751763" };
    case "instagram":
      return { ...widget, embedUrl: widget.embedUrl || "https://www.instagram.com/p/CxSamplePost/" };
    case "trello":
      return { ...widget, boardId: widget.boardId || "family-board" };
    case "maps":
      return { ...widget, query: widget.query || "Langley, BC", zoom: widget.zoom || 12 };
    case "tradingView":
      return { ...widget, symbol: widget.symbol || "TSX:RY" };
    default:
      return widget;
  }
}

function basePreviewConfig(viewId: string, widgets: Widget[], themeId: string) {
  const cols = Math.max(...widgets.map((w) => w.x + w.w), 1);
  const rows = Math.max(...widgets.map((w) => w.y + w.h), 1);
  const view = {
    id: viewId,
    name: viewId,
    themeId,
    cols,
    rows,
    gap: widgets.length === 1 ? 0 : 16,
    padding: widgets.length === 1 ? 0 : 14,
    tilePadding: 16,
    widgets,
  };
  const config = defaultConfig();
  config.name = "Everydaypane";
  config.themeId = themeId;
  config.themes = structuredClone(BUILT_IN_THEMES);
  config.views = [view];
  config.schedule.enabled = false;
  config.alerts.enabled = false;
  config.screenSaver.idle = false;
  config.screenSaver.night = false;
  config.burnIn.shift = false;
  return displayPayload(config, 1, null, viewId, { instantRefresh: false });
}

export type TemplatePreview = {
  id: string;
  name: string;
  category: string;
  tier: string;
  themeId: string | null;
  /** Force night palette for a few templates so the gallery shows both modes. */
  mode: "day" | "night";
  payload: DisplayPayload;
};

/** The holiday layouts show their own season's photo; every other layout shows everyday family photos (Melvin,
 * 2026-11-26: "all the images just have halloween"). Source ids match scripts/template-samples/photos.json. */
function seasonalPhotos(templateId: string): string[] {
  if (templateId === "christmas" || templateId === "new-year") return ["christmas"];
  if (templateId === "halloween") return ["halloween"];
  return ["sample"];
}

export const TEMPLATE_PREVIEWS: TemplatePreview[] = VIEW_TEMPLATES.map((t) => {
  const built = t.build();
  const themeId = t.themeId ?? "aurora";
  const view = {
    id: t.id,
    name: t.name,
    themeId,
    ...built,
    widgets: built.widgets.map(withDemoBindings).map((w) => (w.type === "photos" ? { ...w, sourceIds: seasonalPhotos(t.id) } : w)),
  };
  const config = defaultConfig();
  config.name = "Everydaypane";
  config.themeId = themeId;
  config.themes = structuredClone(BUILT_IN_THEMES);
  config.views = [view];
  config.schedule.enabled = false;
  config.alerts.enabled = false;
  config.screenSaver.idle = false;
  config.screenSaver.night = false;
  config.burnIn.shift = false;
  const payload = displayPayload(config, 1, null, t.id, { instantRefresh: false });
  return {
    id: t.id,
    name: t.name,
    category: t.category,
    tier: t.tier,
    themeId: t.themeId,
    mode: t.id === "night-clock" ? "night" : "day",
    payload,
  };
});

/** Starter layouts in the homepage hero, each also drawn in the other mode for the hero's Day/Night switch
 * (public/home/<id>-<mode>.webp). Keep in step with GALLERY in src/components/site/PaneMock.tsx. */
export const HOME_HERO_IDS = [
  "kitchen-glance",
  "family-hub",
  "calendar-wall",
  "commute-dash",
  "kids-routine",
  "photo-frame",
  "smart-home",
  "night-clock",
];

export const HOME_MODE_TWINS: TemplatePreview[] = TEMPLATE_PREVIEWS.filter((t) => HOME_HERO_IDS.includes(t.id)).map((t) => ({
  ...t,
  id: `home-${t.id}-${t.mode === "night" ? "day" : "night"}`,
  mode: t.mode === "night" ? "day" : "night",
}));

export type WidgetPreview = {
  id: string;
  type: WidgetType;
  name: string;
  /** Grid cells; used to size the Playwright viewport. */
  cols: number;
  rows: number;
  mode: "day" | "night";
  payload: DisplayPayload;
};

/** Samples drawn bigger than the widget's default size, so their whole sample feed fits (the message board's three notes). */
const SAMPLE_SIZE: Partial<Record<WidgetType, { w: number; h: number }>> = { messages: { w: 4, h: 4 } };

export const WIDGET_PREVIEWS: WidgetPreview[] = WIDGET_TYPES.map((type) => {
  const info = WIDGETS[type];
  const size = { ...info.size, ...SAMPLE_SIZE[type] };
  const seeded = newWidget(type, type, { x: 0, y: 0 });
  const widget = withDemoBindings({
    ...seeded,
    x: 0,
    y: 0,
    w: size.w,
    h: size.h,
    ...(info.supportsTitle === false ? {} : { title: info.label }),
  } as Widget);
  return {
    id: `widget-${type}`,
    type,
    name: info.label,
    cols: size.w,
    rows: size.h,
    mode: "day" as const,
    payload: basePreviewConfig(`widget-${type}`, [widget], "aurora"),
  };
});

export function displayShell(opts: { templateId: string; mode: "day" | "night"; assetVersion: string }): string {
  const v = opts.assetVersion;
  return `<!doctype html>
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="theme-color" content="#000000">
<title>${opts.templateId} · Everydaypane</title>
<link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/manrope.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/space-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/outfit.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/dm-sans.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/literata.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/display/display.css?v=${v}">
<script type="module" src="/display/display.js?v=${v}"></script>
</head>
<body data-v="${v}" data-preview="${opts.templateId}" data-preview-mode="${opts.mode}">
<div id="app" class="boot"><div class="boot-logo" aria-hidden="true"></div></div>
</body>
</html>`;
}

export type FeaturePreview = {
  id: string;
  /** Written to public/features/<file>.png for the "Display behaviour" cards on /features/. */
  file: string;
  cols: number;
  rows: number;
  mode: "day" | "night";
  payload: DisplayPayload;
  /** Sample feeds swapped in for this shot only (the preview server reads SAMPLE_FEEDS by path). */
  feeds: Record<string, unknown>;
  /** Drawn over the wall before the shot: "grid" outlines every cell and names the grid's numbers. */
  overlay?: "grid";
  /** Take the shot with the browser offline, so the wall shows its "Offline" pill over saved data. */
  offline?: boolean;
  /** Only a panel of a composite (below), not a card picture of its own. */
  panelOnly?: boolean;
};

/** A card picture made of several real wall shots side by side, each with a label (Morning, Overnight…). */
export type FeatureComposite = {
  file: string;
  width: number;
  height: number;
  columns: number;
  /** Shown between panels in a row of two (the screen saver's "after 10 minutes"). */
  between?: string;
  panels: { id: string; label: string; note?: string; width: number; height: number }[];
};

const fixed = (w: Partial<Widget> & { type: WidgetType; x: number; y: number; w: number; h: number }): Widget => {
  const info = WIDGETS[w.type];
  return withDemoBindings({
    ...newWidget(w.type, `${w.type}-${w.x}-${w.y}`, { x: w.x, y: w.y }),
    ...(info.supportsTitle === false ? {} : { title: info.label }),
    ...w,
  } as Widget);
};

function featureConfig(viewId: string, widgets: Widget[], grid: { cols?: number; rows?: number; themeId?: string } = {}) {
  const config = defaultConfig();
  const cols = grid.cols ?? Math.max(...widgets.map((w) => w.x + w.w));
  const rows = grid.rows ?? Math.max(...widgets.map((w) => w.y + w.h));
  const themeId = grid.themeId ?? "aurora";
  config.name = "Everydaypane";
  config.themeId = themeId;
  config.themes = structuredClone(BUILT_IN_THEMES);
  config.views = [{ id: viewId, name: viewId, themeId, cols, rows, gap: 16, padding: 14, tilePadding: 16, widgets }];
  config.schedule.enabled = false;
  config.alerts.enabled = false;
  config.screenSaver.idle = false;
  config.screenSaver.night = false;
  config.burnIn.shift = false;
  return config;
}

// Smart notices (2026-11-26): the blue strip with a notice that puts the sprinklers and the forecast together.
const smartNoticeView = featureConfig("feature-smart-notices", [
  fixed({ type: "clock", x: 0, y: 0, w: 3, h: 2 }),
  fixed({ type: "rachio", x: 0, y: 2, w: 3, h: 2 }),
  fixed({ type: "weather", x: 3, y: 0, w: 5, h: 4 }),
]);
smartNoticeView.alerts.enabled = true;

const alertsSample = SAMPLE_FEEDS.alerts as { updatedAt: number; alerts: { notice?: boolean }[] };

const regionAlerts = (alerts: Record<string, unknown>[]) => ({ updatedAt: FIXED_NOW, alerts });

// Regional packs (Melvin, 2026-11-27: screenshots on the features cards): the same widgets in two places, each reading
// its own region's sources. Langley reads Alert Ready, BC Hydro, DriveBC and TransLink; Toronto Alert Ready, Ontario
// 511 and the TTC.
// Six by six: a taller grid would letterbox as a portrait view.
const langleyPack = featureConfig("feature-region-bc", [
  fixed({ type: "alerts", x: 0, y: 0, w: 6, h: 2, title: "Alerts" }),
  fixed({ type: "transit", x: 0, y: 2, w: 6, h: 4, title: "TransLink" }),
]);
const torontoTransit = fixed({ type: "transit", x: 0, y: 2, w: 6, h: 4, title: "TTC" });
const torontoPack = featureConfig("feature-region-on", [
  fixed({ type: "alerts", x: 0, y: 0, w: 6, h: 2, title: "Alerts" }),
  {
    ...torontoTransit,
    agency: "ttc",
    stops: [
      { id: "14235", code: "14235", name: "Queen St West at Spadina" },
      { id: "4321", code: "4321", name: "Spadina Station" },
    ],
  } as Widget,
]);
langleyPack.alerts.enabled = true;
torontoPack.alerts.enabled = true;
torontoPack.location = { ...torontoPack.location, name: "Toronto", latitude: 43.65, longitude: -79.38, timeZone: "America/Toronto" };
const langleyFeeds = {
  alerts: regionAlerts([
    {
      id: "naad-rainfall",
      source: "weather",
      severity: "moderate",
      title: "Rainfall warning",
      area: "Alert Ready · Fraser Valley",
      sent: FIXED_NOW - 3 * 3_600_000,
      expires: null,
    },
    {
      id: "bchydro-1",
      source: "power",
      severity: "minor",
      title: "Power outage 3 km away",
      area: "BC Hydro · Walnut Grove · 412 customers",
      sent: FIXED_NOW - 3_600_000,
      expires: null,
    },
    {
      id: "drivebc-1",
      source: "roads",
      severity: "minor",
      title: "Hwy 1 eastbound lane closed",
      area: "DriveBC · 200 Street to 232 Street",
      sent: FIXED_NOW - 2 * 3_600_000,
      expires: null,
    },
  ]),
};
const ttcAt = (min: number) => Math.round(FIXED_NOW / 1000) + min * 60;
const torontoFeeds = {
  alerts: regionAlerts([
    {
      id: "naad-snow",
      source: "weather",
      severity: "moderate",
      title: "Snowfall warning",
      area: "Alert Ready · City of Toronto",
      sent: FIXED_NOW - 2 * 3_600_000,
      expires: null,
    },
    {
      id: "on511-1",
      source: "roads",
      severity: "minor",
      title: "Gardiner Expressway lane closed",
      area: "Ontario 511 · Eastbound at Spadina Avenue",
      sent: FIXED_NOW - 3_600_000,
      expires: null,
    },
  ]),
  transit: {
    updatedAt: FIXED_NOW,
    configured: true,
    stops: {
      "ttc:14235": [
        { route: "501", headsign: "Long Branch", time: ttcAt(3), delay: 0, live: true },
        { route: "510", headsign: "Union Station", time: ttcAt(6), delay: 60, live: true },
        { route: "501", headsign: "Neville Park", time: ttcAt(11), delay: null, live: false },
      ],
      "ttc:4321": [
        { route: "1", headsign: "Vaughan Metropolitan Centre", time: ttcAt(2), delay: 0, live: true },
        { route: "1", headsign: "Finch", time: ttcAt(7), delay: 0, live: true },
        { route: "510", headsign: "Union Station", time: ttcAt(9), delay: 0, live: true },
      ],
    },
  },
};

// Multi-view grid: a 12 × 6 wall with room left over, so the cells, the gap and the edge show under the outline.
const gridView = featureConfig(
  "feature-grid",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 3, h: 2 }),
    fixed({ type: "weather", x: 3, y: 0, w: 5, h: 3 }),
    fixed({ type: "calendarUpNext", x: 8, y: 0, w: 4, h: 3 }),
    fixed({ type: "date", x: 0, y: 2, w: 3, h: 1 }),
    fixed({ type: "agenda", x: 0, y: 3, w: 5, h: 3 }),
    fixed({ type: "garbage", x: 9, y: 4, w: 3, h: 2 }),
  ],
  { cols: 12, rows: 6 },
);

// Widgets on photos: the photo fills the wall and the panels sit on top of it.
const onPhotoView = featureConfig("feature-on-photos", [
  { ...fixed({ type: "photos", x: 0, y: 0, w: 12, h: 6 }), sourceIds: ["sample"], showCaption: false } as Widget,
  fixed({ type: "clock", x: 0, y: 0, w: 3, h: 2, showBackground: false }),
  fixed({ type: "date", x: 0, y: 2, w: 3, h: 1, showBackground: false }),
  fixed({ type: "weather", x: 0, y: 4, w: 5, h: 2 }),
  fixed({ type: "calendarUpNext", x: 8, y: 0, w: 4, h: 3 }),
]);

// Offline: an everyday wall drawn from saved data with the amber pill in the corner.
const offlineView = featureConfig("feature-offline", [
  fixed({ type: "clock", x: 0, y: 0, w: 3, h: 2 }),
  fixed({ type: "date", x: 0, y: 2, w: 3, h: 1 }),
  fixed({ type: "weather", x: 3, y: 0, w: 5, h: 3 }),
  fixed({ type: "agenda", x: 0, y: 3, w: 4, h: 3 }),
  fixed({ type: "meals", x: 4, y: 3, w: 4, h: 3 }),
  fixed({ type: "messages", x: 8, y: 0, w: 4, h: 6 }),
]);

export const FEATURE_PREVIEWS: FeaturePreview[] = [
  {
    id: "feature-smart-notices",
    file: "smart-notices",
    cols: 8,
    rows: 4,
    mode: "day",
    payload: displayPayload(smartNoticeView, 1, null, "feature-smart-notices", { instantRefresh: false }),
    feeds: { alerts: { ...alertsSample, alerts: alertsSample.alerts.filter((a) => a.notice) } },
  },
  {
    id: "feature-region-bc",
    file: "region-bc",
    cols: 6,
    rows: 6,
    mode: "day",
    payload: displayPayload(langleyPack, 1, null, "feature-region-bc", { instantRefresh: false }),
    feeds: langleyFeeds,
    panelOnly: true,
  },
  {
    id: "feature-region-on",
    file: "region-on",
    cols: 6,
    rows: 6,
    mode: "day",
    payload: displayPayload(torontoPack, 1, null, "feature-region-on", { instantRefresh: false }),
    feeds: torontoFeeds,
    panelOnly: true,
  },
  {
    id: "feature-grid",
    file: "multi-view-grid",
    cols: 12,
    rows: 6,
    mode: "day",
    payload: displayPayload(gridView, 1, null, "feature-grid", { instantRefresh: false }),
    feeds: {},
    overlay: "grid",
  },
  {
    id: "feature-on-photos",
    file: "widgets-on-photos",
    cols: 12,
    rows: 6,
    mode: "day",
    payload: displayPayload(onPhotoView, 1, null, "feature-on-photos", { instantRefresh: false }),
    feeds: {},
  },
  {
    id: "feature-offline",
    file: "offline-burn-in",
    cols: 12,
    rows: 6,
    mode: "day",
    payload: displayPayload(offlineView, 1, null, "feature-offline", { instantRefresh: false }),
    feeds: {},
    offline: true,
  },
];

// Composites: real wall shots next to each other. Template ids are the starter templates' own previews.
const HD = { width: 1920, height: 1080 };
export const FEATURE_COMPOSITES: FeatureComposite[] = [
  {
    file: "regional-packs",
    width: 1600,
    height: 880,
    columns: 2,
    panels: [
      { id: "feature-region-bc", label: "Langley, B.C.", width: 960, height: 960 },
      { id: "feature-region-on", label: "Toronto, Ont.", width: 960, height: 960 },
    ],
  },
  {
    file: "time-of-day",
    width: 1920,
    height: 1200,
    columns: 2,
    panels: [
      { id: "kitchen-glance", label: "Morning", note: "From 6:00 AM", ...HD },
      { id: "family-hub", label: "Afternoon", note: "From noon", ...HD },
      { id: "kitchen-command", label: "Evening", note: "From sunset", ...HD },
      { id: "night-clock", label: "Overnight", note: "From 10:00 PM, night mode and dimmed", ...HD },
    ],
  },
  {
    file: "screen-saver",
    width: 1920,
    height: 620,
    columns: 2,
    between: "After 10 minutes idle",
    panels: [
      { id: "kitchen-glance", label: "In Use", ...HD },
      { id: "photo-frame", label: "Photo Frame", note: "A tap wakes it", ...HD },
    ],
  },
];

// Blog walls (Melvin, 2026-11-26: blog posts "visually appealing and with several pictures"): whole walls built for
// one post each, from the same real widgets and sample feeds, written to public/blog/<file>.png at 1920 × 1080.
// `npm run templates:previews` redraws them with everything else; PREVIEW_ONLY=blog-morning-brief draws one.
const WALL = { cols: 12, rows: 8 };
const blogHa = SAMPLE_FEEDS.ha as { entities: Record<string, unknown> };
const blogLights = {
  ...blogHa,
  entities: {
    ...blogHa.entities,
    "hue.living_room": { id: "hue.living_room", state: "on", name: "Living Room", changed: FIXED_NOW, brightness: 200, color: "#ffb347" },
    "govee.tv_strip": {
      id: "govee.tv_strip",
      state: "on",
      name: "TV Light Strip",
      changed: FIXED_NOW,
      brightness: 150,
      color: "#7048e8",
      scenes: ["Movie Night", "Sunset", "Aurora", "Reading"],
    },
    "lifx.porch": { id: "lifx.porch", state: "off", name: "Front Porch", changed: FIXED_NOW, brightness: 0, color: "#ffffff" },
  },
};
const light = (provider: "hue" | "govee" | "lifx", entityId: string, title: string, x: number, y: number) =>
  ({ ...fixed({ type: "haEntity", x, y, w: 4, h: 3, title }), provider, entityId, control: "light" }) as Widget;

const briefWall = featureConfig(
  "blog-morning-brief",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 4, h: 2 }),
    { ...fixed({ type: "brief", x: 4, y: 0, w: 8, h: 2 }), layout: "sentence" } as Widget,
    fixed({ type: "weather", x: 0, y: 2, w: 5, h: 3 }),
    { ...fixed({ type: "agenda", x: 5, y: 2, w: 4, h: 6 }), title: "Today" } as Widget,
    fixed({ type: "garbage", x: 9, y: 2, w: 3, h: 2 }),
    { ...fixed({ type: "meals", x: 9, y: 4, w: 3, h: 4 }), days: 1 } as Widget,
    fixed({ type: "countdown", x: 0, y: 5, w: 5, h: 3 }),
  ],
  WALL,
);
const briefList = featureConfig("blog-brief-list", [{ ...fixed({ type: "brief", x: 0, y: 0, w: 6, h: 2 }), layout: "list" } as Widget]);

const smokeAlerts = {
  updatedAt: FIXED_NOW,
  alerts: [
    {
      id: "evac:sample",
      source: "evacuations",
      severity: "moderate",
      title: "Evacuation order nearby: Chilliwack Lake area",
      area: "Chilliwack Lake wildfire",
      description: "Wildfire. 212 homes. Issued by Fraser Valley Regional District. About 88 km away. Leave the area now.",
      sent: FIXED_NOW - 40 * 60_000,
      expires: null,
    },
    {
      id: "naad-smoke",
      source: "weather",
      severity: "moderate",
      title: "Special air quality statement",
      area: "Metro Vancouver - Fraser Valley",
      description: "Wildfire smoke is causing poor air quality. Limit time outdoors and keep windows closed.",
      sent: FIXED_NOW - 3 * 3_600_000,
      expires: null,
    },
  ],
};
const wildfireWall = featureConfig(
  "blog-wildfire-season",
  [
    fixed({ type: "wildfires", x: 0, y: 0, w: 6, h: 8 }),
    fixed({ type: "alerts", x: 6, y: 0, w: 6, h: 3 }),
    fixed({ type: "airQuality", x: 6, y: 3, w: 3, h: 2 }),
    fixed({ type: "weather", x: 9, y: 3, w: 3, h: 2 }),
    fixed({ type: "radar", x: 6, y: 5, w: 3, h: 3 }),
    fixed({ type: "rivers", x: 9, y: 5, w: 3, h: 3 }),
  ],
  WALL,
);
wildfireWall.alerts.enabled = true;

const lightsWall = featureConfig(
  "blog-smart-lights",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 4, h: 2 }),
    fixed({ type: "presence", x: 0, y: 2, w: 4, h: 3 }),
    fixed({ type: "haEntity", x: 0, y: 5, w: 4, h: 3, title: "Thermostat", control: "climate" }),
    light("hue", "hue.living_room", "Living Room", 4, 0),
    light("govee", "govee.tv_strip", "TV Light Strip", 8, 0),
    { ...light("lifx", "lifx.porch", "Front Porch", 4, 3), h: 2 } as Widget,
    fixed({ type: "camera", x: 4, y: 5, w: 4, h: 3, title: "Backyard" }),
    fixed({ type: "media", x: 8, y: 3, w: 4, h: 5 }),
  ],
  WALL,
);

const mealsWall = featureConfig(
  "blog-meals-wall",
  [
    { ...fixed({ type: "meals", x: 0, y: 0, w: 8, h: 5 }), days: 5, title: "This Week" } as Widget,
    { ...fixed({ type: "shopping", x: 8, y: 0, w: 4, h: 8 }), groupByCategory: true, allowCheck: true, count: 14 } as Widget,
    fixed({ type: "messages", x: 0, y: 5, w: 5, h: 3 }),
    fixed({ type: "editQr", x: 5, y: 5, w: 3, h: 3 }),
  ],
  WALL,
);

// Second batch of blog walls (Melvin, 2026-11-27: "do them all", ten more in-depth posts).
const winterAlerts = regionAlerts([
  {
    id: "naad-snow-bc",
    source: "weather",
    severity: "moderate",
    title: "Snowfall warning",
    area: "Alert Ready · Metro Vancouver - Fraser Valley",
    description: "Snow, heavy at times, with 10 to 15 cm expected by Thursday morning. Prepare for quickly changing road conditions.",
    sent: FIXED_NOW - 2 * 3_600_000,
    expires: null,
  },
  {
    id: "drivebc-coq",
    source: "roads",
    severity: "minor",
    title: "Hwy 5 Coquihalla: winter tires and chains required",
    area: "DriveBC · Hope to Merritt",
    sent: FIXED_NOW - 3_600_000,
    expires: null,
  },
]);
const winterWall = featureConfig(
  "blog-winter",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 3, h: 2 }),
    fixed({ type: "school", x: 3, y: 0, w: 3, h: 2 }),
    fixed({ type: "alerts", x: 6, y: 0, w: 6, h: 2 }),
    { ...fixed({ type: "drivebc", x: 0, y: 2, w: 7, h: 4 }), title: "Highway Cameras" } as Widget,
    fixed({ type: "snow", x: 7, y: 2, w: 5, h: 4 }),
    fixed({ type: "weather", x: 0, y: 6, w: 7, h: 2 }),
    fixed({ type: "agenda", x: 7, y: 6, w: 5, h: 2 }),
  ],
  WALL,
);
winterWall.alerts.enabled = true;

const langleyPreset = SCHOOL_PRESETS.find((p) => p.id === "sd35-elementary-2026-27");
if (!langleyPreset) throw new Error("Langley elementary preset is missing");
const { calendarName, firstDay, lastDay, daysOff } = langleyPreset;
const langleyElementary = { calendarName, firstDay, lastDay, daysOff };
const schoolWall = featureConfig(
  "blog-school-year",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 4, h: 2 }),
    { ...fixed({ type: "schoolDays", x: 0, y: 2, w: 4, h: 4 }), count: 6 } as Widget,
    fixed({ type: "school", x: 0, y: 6, w: 4, h: 2 }),
    { ...fixed({ type: "calendarMonth", x: 4, y: 0, w: 8, h: 8 }), weeks: 4 } as Widget,
  ],
  WALL,
);

const airthingsSample = SAMPLE_FEEDS.airthings as { devices: Record<string, unknown>[] };
const basementAir = {
  ...airthingsSample,
  devices: [
    ...airthingsSample.devices,
    {
      serial: "2960000002",
      name: "Basement",
      recorded: FIXED_NOW - 10 * 60_000,
      battery: 64,
      readings: [
        { kind: "radon", value: 212, unit: "Bq/m³", level: "poor" },
        { kind: "co2", value: 640, unit: "ppm", level: "good" },
        { kind: "voc", value: 310, unit: "ppb", level: "fair" },
        { kind: "humidity", value: 52, unit: "%", level: "good" },
        { kind: "temp", value: 18.4, unit: "°C", level: "good" },
      ],
    },
  ],
};
const radonAlerts = regionAlerts([
  {
    id: "airthings:radon:2960000002:sample",
    source: "indoorAir",
    severity: "moderate",
    title: "High radon: Basement",
    area: "Basement",
    description: "212 Bq/m³. Airthings flags radon from 150 Bq/m³; open windows and check the long-term average in the Airthings app.",
    sent: FIXED_NOW - 10 * 60_000,
    expires: null,
  },
]);
const indoorAirWall = featureConfig(
  "blog-indoor-air",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 4, h: 2 }),
    fixed({ type: "airQuality", x: 0, y: 2, w: 4, h: 3 }),
    fixed({ type: "airthings", x: 4, y: 0, w: 4, h: 5 }),
    fixed({ type: "weather", x: 8, y: 0, w: 4, h: 5 }),
    fixed({ type: "alerts", x: 0, y: 5, w: 6, h: 3 }),
    { ...fixed({ type: "agenda", x: 6, y: 5, w: 6, h: 3 }), title: "Today" } as Widget,
  ],
  WALL,
);
indoorAirWall.alerts.enabled = true;

const birthdayWall = featureConfig(
  "blog-birthday",
  [
    fixed({ type: "clock", x: 0, y: 0, w: 4, h: 2 }),
    { ...fixed({ type: "agenda", x: 0, y: 2, w: 4, h: 6 }), title: "Today" } as Widget,
    { ...fixed({ type: "countdown", x: 4, y: 0, w: 8, h: 5 }), title: "Countdowns" } as Widget,
    fixed({ type: "photos", x: 4, y: 5, w: 5, h: 3 }),
    fixed({ type: "weather", x: 9, y: 5, w: 3, h: 3 }),
  ],
  WALL,
);

export const BLOG_PREVIEWS: FeaturePreview[] = [
  {
    id: "blog-morning-brief",
    file: "morning-brief-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(briefWall, 1, null, "blog-morning-brief", { instantRefresh: false }),
    feeds: {},
  },
  {
    id: "blog-brief-list",
    file: "morning-brief-list",
    cols: 6,
    rows: 2,
    mode: "day",
    payload: displayPayload(briefList, 1, null, "blog-brief-list", { instantRefresh: false }),
    feeds: {},
  },
  {
    id: "blog-wildfire-season",
    file: "wildfire-season-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(wildfireWall, 1, null, "blog-wildfire-season", { instantRefresh: false }),
    feeds: { alerts: smokeAlerts, air: { updatedAt: FIXED_NOW, aqhi: 7, usAqi: 154, pm25: 58.4 } },
  },
  {
    id: "blog-smart-lights",
    file: "smart-lights-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(lightsWall, 1, null, "blog-smart-lights", { instantRefresh: false }),
    feeds: { ha: blogLights },
  },
  {
    id: "blog-meals-wall",
    file: "meals-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(mealsWall, 1, null, "blog-meals-wall", { instantRefresh: false }),
    feeds: {},
  },
  {
    id: "blog-winter",
    file: "winter-roads-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(winterWall, 1, null, "blog-winter", { instantRefresh: false }),
    feeds: {
      alerts: winterAlerts,
      school: {
        updatedAt: FIXED_NOW,
        state: "delayed",
        summary: "Late start",
        detail: "Schools open at 10 AM because of snow",
        districtName: "Langley School District",
      },
    },
  },
  {
    id: "blog-school-year",
    file: "school-year-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(schoolWall, 1, null, "blog-school-year", { instantRefresh: false }),
    // The real Langley elementary preset, so the post's picture shows the district's own dates.
    feeds: { "school-days": { updatedAt: FIXED_NOW, ...langleyElementary, lunches: ["Pizza day", "", "Sushi", "", "Hot dog day"] } },
  },
  {
    id: "blog-indoor-air",
    file: "indoor-air-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(indoorAirWall, 1, null, "blog-indoor-air", { instantRefresh: false }),
    feeds: { airthings: basementAir, alerts: radonAlerts },
  },
  {
    id: "blog-birthday",
    file: "birthday-wall",
    ...WALL,
    mode: "day",
    payload: displayPayload(birthdayWall, 1, null, "blog-birthday", { instantRefresh: false }),
    feeds: {},
  },
];
