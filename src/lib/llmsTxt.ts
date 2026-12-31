// Curated markdown overview for agents at /llms.txt (https://llmstxt.org/). Built from the same product, plan,
// compare and blog sources as the public pages, so a new guide or widget group shows up here without a second list.

import { POSTS, type PostKind } from "@/content/posts";

import { BRAND } from "./brand";
import { COMPETITORS } from "./compare";
import { HOME_FAQS } from "./faqs";
import { FEATURE_BEHAVIOURS, FEATURE_WIDGET_GROUPS } from "./marketingFeatures";
import { MARKETING_PLANS } from "./marketingPlans";
import { FREE_LIMITS, PAID_LIMITS } from "./plans";
import { CONTACT_EMAIL, SITE_URL } from "./site";

function abs(path: string): string {
  return `${SITE_URL}${path}`;
}

function item(name: string, path: string, note: string): string {
  return `- [${name}](${abs(path)}): ${note}`;
}

function postItem(post: { slug: string; title: string; description: string }): string {
  return item(post.title, `/blog/${post.slug}/`, post.description);
}

function postsOf(kind: PostKind) {
  return POSTS.filter((p) => p.kind === kind);
}

/** Markdown body of GET /llms.txt. */
export function llmsTxt(): string {
  const free = MARKETING_PLANS.find((p) => p.id === "free");
  const paid = MARKETING_PLANS.find((p) => p.id === "paid");
  const widgetCount = FEATURE_WIDGET_GROUPS.reduce((n, g) => n + g.items.length, 0);
  const widgetLines = FEATURE_WIDGET_GROUPS.map((g) => `- ${g.title}: ${g.items.map((i) => i.name).join(", ")}`);
  const behaviourLines = FEATURE_BEHAVIOURS.map((b) => `- ${b.name}: ${b.blurb}`);
  const faqLines = HOME_FAQS.map((f) => `#### ${f.q}\n\n${f.a}`);

  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.lede}`,
    "",
    `Base URL: ${SITE_URL}/`,
    "",
    `${BRAND.name} is a wall dashboard for the home, in the spirit of MagicMirror and DAKboard. It is built for a landscape kitchen panel (about 1920 × 1080 touch) and runs on any screen with a browser. Families set it up from a household panel that works on phones. The public site is in Canadian English. The product name is written Everydaypane (one word, capital E only).`,
    "",
    "### How a household uses it",
    "",
    "- Start free from the homepage. Sign-in is an email code (Clerk). Every new household gets 14 days of Household with no card.",
    "- The wall opens `/display/` and unlocks with a phone QR or a signed-in household member. Household settings live at `/household/`. Family phones use `/family/` or the Everydaypane app.",
    "- Pages under `/household/`, `/admin/`, `/family/`, `/signin/`, `/api/`, `/d/` and `/display/` are private or for signed-in use. robots.txt asks crawlers to leave them alone. This file covers the public marketing site only.",
    "",
    "### Plans",
    "",
    `- Free: $0. ${free?.blurb ?? "Two wall displays with the essentials."} Limits: ${FREE_LIMITS.displays} displays, ${FREE_LIMITS.views} view, ${FREE_LIMITS.calendars} Google calendars, and the core widgets (clock, date, weather, photos, calendars, notes, WiFi QR, countdowns).`,
    `- Household: $${paid?.priceMonthly ?? 7}/month or $${paid?.priceYearly ?? 59}/year. ${paid?.blurb ?? "The whole house on every screen."} Up to ${PAID_LIMITS.displays} displays, ${PAID_LIMITS.views} views and ${PAID_LIMITS.calendars} calendars, every widget, and AI assistants.`,
    "- No ads. Prices on the site are in US dollars.",
    "",
    "### Widgets",
    "",
    `${widgetCount} widgets, grouped as on the features page. Free includes the core set; Household unlocks the rest.`,
    "",
    ...widgetLines,
    "",
    "### Display behaviour",
    "",
    ...behaviourLines,
    "",
    "### Questions people ask",
    "",
    ...faqLines.flatMap((block, i) => (i === 0 ? [block] : ["", block])),
    "",
    "## Product",
    "",
    "Public pages that describe the product, plans and features.",
    "",
    item("Home", "/", "What Everydaypane is, live try-it demos, widget list and FAQ."),
    item("Features", "/features/", "Every widget with a sample picture, plus display behaviour, smart notices and regional packs."),
    item(
      "Pricing",
      "/pricing/",
      `Free vs Household. Household is $${paid?.priceYearly ?? 59}/year or $${paid?.priceMonthly ?? 7}/month after a 14-day trial.`,
    ),
    item("Compare", "/compare/", "Fair comparisons with DAKboard, MagicMirror, Skylight, Echo Show, Hearth, Cozyla and Home Screens."),
    item("Blog", "/blog/", "Setup guides, comparisons, family stories and release notes."),
    "",
    "## Compare",
    "",
    "One page per competitor. Facts are checked against vendor pages; each page says when the other product is the better pick.",
    "",
    ...COMPETITORS.map((c) => item(`${BRAND.name} vs ${c.name}`, `/compare/${c.slug}/`, c.summary)),
    "",
    "## Guides",
    "",
    "How-to and topic pages for setting up a kitchen wall, calendars, chores, local B.C. life and AI assistants.",
    "",
    ...postsOf("guide").map(postItem),
    "",
    "## Comparisons on the blog",
    "",
    ...postsOf("compare").map(postItem),
    "",
    "## Stories",
    "",
    ...postsOf("story").map(postItem),
    "",
    "## Legal and contact",
    "",
    item("Privacy", "/privacy/", "Household data, Google APIs, sign-in and secrets. No ads and no tracking cookies."),
    item("Terms", "/terms/", "Acceptable use, accounts, Free and Household plans, and liability limits."),
    item("Contact", "/contact/", `Support, Household questions and privacy requests: ${CONTACT_EMAIL}.`),
    "",
    "## Optional",
    "",
    "Release notes, feeds and crawl files. Useful for history; the pages above are enough to understand the product.",
    "",
    ...postsOf("release").map(postItem),
    item("Blog RSS", "/blog/feed.xml/", "RSS feed of every public post."),
    item("Sitemap", "/sitemap.xml", "Every indexable public URL."),
    item("Robots", "/robots.txt", "Which paths crawlers may fetch."),
    "",
  ];

  return lines.join("\n");
}
