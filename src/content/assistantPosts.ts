// The posts for AI assistant connections (Melvin, 2026-12-21: "ensure that there are blog posts and emails that
// articulate this support. Don't forget to add screenshots"). Pictures are real screens from
// scripts/assistant-screenshots.mjs; the flyer in them is made up and says so. Screenshots of Claude or ChatGPT
// themselves are theirs, so their steps are words only. The setup guide's slug is linked from the settings card.

import type { Block, Figure, Post } from "./posts";

const DATE = "2026-12-21";

function guide(slug: string, title: string, description: string, body: Block[]): Post {
  return {
    slug,
    title,
    description,
    date: DATE,
    tag: "Guides",
    kind: "guide",
    image: "/blog/assistant-wall.png",
    body: [...body, { cta: true }],
  };
}

function fig(src: string, w: number, h: number, alt: string, caption: string, size?: Figure["size"]): Figure {
  return { src: `/blog/${src}`, w, h, alt, caption, ...(size ? { size } : {}) };
}

const flyer = fig(
  "assistant-flyer.webp",
  1600,
  760,
  "An example holiday week flyer beside a kitchen wall showing its four events, with the request: add these to our calendar",
  "An example flyer, one sentence, and the week is on the wall.",
);
const consent = fig(
  "assistant-consent.webp",
  358,
  541,
  "The Everydaypane consent screen asking whether to connect Claude, listing what it can and can't see",
  "You see what it can do before you allow it, and can leave adding switched off.",
  "phone",
);
const settings = fig(
  "assistant-settings.webp",
  868,
  368,
  "The AI Assistants card in settings with the connector address and a connected Claude",
  "The connector address, and every assistant that's connected, with Disconnect beside it.",
);
const wall = fig(
  "assistant-wall.png",
  1920,
  1080,
  "A kitchen wall with the clock, weather, a note, the week's events, five dinners and a shopping list added by an assistant",
  "The events, dinners, shopping and note here were all added by an assistant.",
);
const phoneCalendar = fig(
  "assistant-phone-calendar.webp",
  390,
  844,
  "The family calendar on a phone listing four events added by an assistant, each with a Delete button",
  "What it adds is ordinary family events you can delete from your phone.",
  "phone",
);
const phoneShopping = fig(
  "assistant-phone-shopping.webp",
  390,
  844,
  "The shopping list on a phone sorted by aisle, with milk marked low",
  "Shopping lands in the same list, sorted by aisle.",
  "phone",
);

export const ASSISTANT_POSTS: Post[] = [
  guide(
    "connect-ai-assistant",
    "Connect Claude or ChatGPT to Your Kitchen Wall",
    "Set up an AI assistant with your Everydaypane household, so it can read the family's week and add events, dinners, shopping and notes for you.",
    [
      {
        p: "You can now ask an AI assistant about your family's week, and ask it to add to it. Everydaypane speaks the Model Context Protocol (MCP), the open standard assistants use to connect to other services, so Claude, ChatGPT and other apps that accept a custom connector can work with your calendar, meals, shopping list and to-dos. It takes about two minutes, and it's part of Household, including the 14-day trial.",
      },
      { img: flyer },
      { h2: "Copy the Connector Address" },
      {
        p: "In the household panel open **Settings**, then **Home**, and find **AI Assistants**. The same card is on the family page and in the app's **More** tab, so everyone in the family can connect their own. The address is `https://www.everydaypane.com/api/mcp/`.",
      },
      { img: settings },
      { h2: "Add It in Claude" },
      {
        ol: [
          "Open claude.ai and go to **Customize**, then **Connectors**.",
          "Choose **Add**, then **Add custom connector**.",
          "Paste the connector address, choose **Continue**, then **Add**.",
          "Choose **Connect** and sign in to Everydaypane.",
        ],
      },
      {
        p: "On a Claude Team or Enterprise plan, an owner adds the connector for the organization first. In Claude Code, run `claude mcp add --transport http everydaypane https://www.everydaypane.com/api/mcp/`, then `/mcp` to sign in.",
      },
      { h2: "Add It in ChatGPT" },
      {
        p: "ChatGPT calls this a custom MCP server. At the time of writing you add it from **Plugins**, with the **+** button and **Add custom MCP server**: give it a name, paste the connector address, choose OAuth and sign in. OpenAI has moved these menus before and which plans include them varies, so if yours looks different, search OpenAI's help centre for “custom MCP server” for the current steps.",
      },
      { h2: "Allow It" },
      {
        p: "Signing in brings you to a screen that names the app, your household and what it would be able to do. Leave **Let It Add Things** ticked to let it write, or untick it for an assistant that can only answer questions. Then choose **Allow**.",
      },
      { img: consent },
      { h2: "Try It" },
      {
        ul: [
          "“What's on for us this week?”",
          "“Plan five easy dinners and put what we need on the shopping list.”",
          "“Add swimming on Tuesdays at 5 for the next four weeks.”",
          "“Add the dates in this newsletter to our calendar.”",
          "“Leave a note on the wall that dinner's at 6.”",
        ],
      },
      { img: wall },
      { h2: "What It Can and Can't Do" },
      {
        ul: [
          "**Reads** the calendar, meal plan, shopping list, to-do lists, weather and family members' names.",
          "**Adds** family calendar events, meals, shopping, to-dos and message board notes, and ticks things off.",
          "**Never deletes** anything. It can replace a planned meal, and is told to ask you first.",
          "**Never sees** who's home, cameras, smart devices, photos, settings or passwords.",
          "**Never changes** your Google, Microsoft or linked calendars. Its events go on the wall's own Family calendar.",
        ],
      },
      {
        tip: "What an assistant reads is handled under that company's privacy policy, not only ours. Disconnect it any time from the AI Assistants card, and it loses access at once.",
      },
    ],
  ),
  guide(
    "school-newsletter-to-kitchen-calendar",
    "Get a School Newsletter Onto the Kitchen Calendar",
    "Hand a flyer or newsletter to your AI assistant and have the dates on the kitchen wall, without typing them one by one.",
    [
      {
        p: "The dates arrive as a PDF, a photo of a flyer stuck to the fridge, or a long email from the school. Typing them into a calendar is the job that gets put off until the morning of the thing. An assistant connected to your Everydaypane household can read the page and put the events on the wall for you.",
      },
      { img: flyer },
      { h2: "How It Works" },
      {
        ol: [
          "[Connect your assistant](/blog/connect-ai-assistant/) once. It takes about two minutes.",
          "Take a photo of the flyer, or attach the newsletter, in your assistant.",
          "Ask: “Add the dates that matter to us to the family calendar.”",
          "Check the list it reads back, correct anything, and say yes.",
        ],
      },
      {
        p: "Check the dates before you say yes. An assistant can misread a blurry photo or a two-column layout, and it's much quicker to fix a list than to find a wrong event later.",
      },
      { h2: "What Lands on Your Phone" },
      {
        p: "The events join the wall's Family calendar, the same one you add to from your phone. Anything already there with the same name and time is skipped, so sending the same newsletter twice doesn't double it up.",
      },
      { img: phoneCalendar },
      { h2: "Then Do the Rest of the Week" },
      {
        p: "Once it can see the week, the next questions get useful: which nights are busy, what's quick to cook on those, and what to buy. Ask it to plan the dinners and add the shopping while you're there.",
      },
      { img: phoneShopping },
      { img: wall },
      {
        tip: "Only want dates the wall can follow by itself? If the school publishes an iCal link, add it under Settings, then Calendar Links, and it stays up to date with no assistant at all.",
      },
    ],
  ),
];
