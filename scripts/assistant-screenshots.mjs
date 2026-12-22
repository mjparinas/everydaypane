// The pictures for the AI assistant guides and email (Melvin, 2026-12-21: "add screenshots to any guides, emails or
// tutorials"). Real screens of a production build: it starts `next start` on a fresh database, connects an assistant
// through the real consent page, has it add a week from an example flyer over MCP, then photographs the consent page,
// Settings, the family page and the wall. The flyer is made up. Weather comes from the template samples.
//   NEXT_PUBLIC_SITE_URL=https://www.everydaypane.com npm run build && node scripts/assistant-screenshots.mjs
// Writes public/blog/assistant-wall.png, assistant-*.webp and public/features/assistants.png. CHROMIUM_PATH=… to use a local Chromium.
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as esbuild from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.E2E_PORT ?? 3102);
const BASE = `http://localhost:${PORT}`;
const DB = join(root, "assistant-shots.db");
const out = (name) => join(root, "public", "blog", `${name}.webp`);
rmSync(DB, { force: true });

const load = async (entry, name) => {
  const outfile = join(root, "node_modules", ".cache", `${name}.mjs`);
  await esbuild.build({
    entryPoints: [join(root, entry)],
    outfile,
    bundle: true,
    format: "esm",
    platform: "node",
    packages: "external",
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
};
const { SAMPLE_FEEDS } = await load("scripts/template-preview-data.ts", "template-preview-data");
const { newWidget } = await load("src/lib/config/widgets.ts", "widgets");

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  cwd: root,
  env: {
    ...process.env,
    DATABASE_URL: `file:${DB}`,
    SESSION_SECRET: "assistant-shots-secret-0123456789abcdef01",
    ADMIN_EMAILS: "sam@example.com",
    RESEND_API_KEY: "",
    AUTH_TEST_MODE: "1",
    CLERK_SECRET_KEY: "",
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
    NODE_ENV: "production",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));

const webp = async (png, name, width) => {
  const image = sharp(png);
  if (width) image.resize({ width });
  const info = await image.webp({ quality: 84 }).toFile(out(name));
  console.log(`wrote public/blog/${name}.webp  ${info.width} × ${info.height}`);
};

try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${BASE}/api/health/`)).ok) break;
    } catch {}
    if (i > 60) throw new Error(`Server didn't start:\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "America/Vancouver" });
  const page = await context.newPage();
  await page.goto(`${BASE}/household/`);
  await page.waitForURL(/\/signin\//);
  await page.getByLabel("Email").fill("sam@example.com");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.waitForURL(/\/household\//);

  const ok = async (r) => {
    if (!r.ok()) throw new Error(`${r.url()}: ${r.status()} ${await r.text()}`);
    return r.json();
  };
  const post = (path, data) => page.request.post(`${BASE}${path}`, { headers: { origin: BASE }, data }).then(ok);

  // A wall that shows what an assistant fills in.
  const { config, version } = await ok(await page.request.get(`${BASE}/api/household/config/`));
  const at = (type, x, y, w, h, patch = {}) => ({ ...newWidget(type, `shot-${type}`, { x, y }), x, y, w, h, ...patch });
  config.name = "Our Family";
  Object.assign(config.views[0], {
    cols: 12,
    rows: 8,
    widgets: [
      at("clock", 0, 0, 4, 2),
      at("weather", 0, 2, 4, 3),
      at("messages", 0, 5, 4, 3),
      at("agenda", 4, 0, 4, 8, { range: "upcoming", days: 7 }),
      at("meals", 8, 0, 4, 4, { days: 5 }),
      at("shopping", 8, 4, 4, 4, { groupByCategory: false }),
    ],
  });
  config.schedule.enabled = false;
  await ok(await page.request.put(`${BASE}/api/household/config/`, { headers: { origin: BASE }, data: { baseVersion: version, config } }));

  // Connect, photographing the consent page on a phone.
  const redirect = "https://claude.ai/api/mcp/auth_callback";
  const client = await post("/api/oauth/register/", { client_name: "Claude", redirect_uris: [redirect] });
  const verifier = randomBytes(40).toString("base64url");
  const query = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: redirect,
    response_type: "code",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  let back = "";
  await context.route("https://claude.ai/**", (route) => {
    back = route.request().url();
    return route.fulfill({ status: 200, contentType: "text/html", body: "Connected" });
  });
  const phone = { width: 390, height: 844 };
  await page.setViewportSize(phone);
  await page.goto(`${BASE}/oauth/authorize/?${query}`);
  await page.getByRole("button", { name: "Allow", exact: true }).waitFor();
  const card = page.locator(".card");
  await webp(await card.screenshot(), "assistant-consent");
  await page.getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForURL((u) => u.hostname === "claude.ai");
  const token = await page.request
    .post(`${BASE}/api/oauth/token/`, {
      form: {
        grant_type: "authorization_code",
        code: new URL(back).searchParams.get("code"),
        client_id: client.client_id,
        redirect_uri: redirect,
        code_verifier: verifier,
      },
    })
    .then(ok);

  // The assistant adds a week from the flyer below.
  let id = 0;
  const call = async (name, args) => {
    const body = await page.request
      .post(`${BASE}/api/mcp/`, {
        headers: { authorization: `Bearer ${token.access_token}` },
        data: { jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } },
      })
      .then(ok);
    if (body.result.isError) throw new Error(`${name}: ${body.result.content[0].text}`);
    return body.result;
  };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Vancouver" }).format(Date.now());
  const day = (n) => new Date(Date.parse(`${today}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const nice = (n) =>
    new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(
      Date.parse(`${day(n)}T12:00:00Z`),
    );
  const flyer = [
    { n: 1, title: "Gingerbread Workshop", start: "10:00", end: "11:30", shown: "10:00 – 11:30 AM" },
    { n: 2, title: "Family Skate", start: "13:00", end: "15:00", shown: "1:00 – 3:00 PM" },
    { n: 3, title: "Lantern Walk", start: "16:30", end: "18:00", shown: "4:30 – 6:00 PM" },
    { n: 5, title: "Holiday Movie Morning", start: "09:30", end: "11:30", shown: "9:30 – 11:30 AM" },
  ];
  await call("add_events", {
    events: flyer.map((e) => ({ title: e.title, date: day(e.n), startTime: e.start, endTime: e.end })),
  });
  await call("plan_meals", {
    meals: ["Tacos", "Salmon and Rice", "Homemade Pizza", "Chicken Soup", "Turkey Dinner"].map((text, n) => ({
      date: day(n),
      slot: "dinner",
      text,
    })),
  });
  await call("add_shopping", {
    items: [{ name: "Tortillas" }, { name: "Salmon" }, { name: "Mozzarella" }, { name: "Cranberries" }, { name: "Milk", runningLow: true }],
  });
  await call("post_note", { text: "Skates are by the front door for Wednesday!", colour: "blue" });

  const today8am = `${today}T08:00:00-07:00`;
  // The wall, from the real feeds: a morning clock, sample weather, and none of today's real road alerts.
  await page.clock.install({ time: new Date(today8am) });
  await page.route(/\/api\/display\/alerts\//, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ updatedAt: Date.parse(today8am), alerts: [] }) }),
  );
  await page.route(/\/api\/display\/weather\//, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SAMPLE_FEEDS.weather) }),
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(`${BASE}/household/preview/${config.views[0].id}/?mode=day`);
  await page.getByText("Gingerbread Workshop").first().waitFor();
  await page.getByText("Chicken Soup").first().waitFor();
  await page.waitForTimeout(1500);
  const wall = await page.screenshot();
  // A PNG, because it is also the posts' hero and social preview.
  await sharp(wall)
    .png({ compressionLevel: 9, palette: true })
    .toFile(join(root, "public", "blog", "assistant-wall.png"));
  console.log("wrote public/blog/assistant-wall.png  1920 × 1080");

  // The flyer, what was asked, and the wall.
  const rows = flyer.map((e) => `<li><b>${nice(e.n)}</b><span>${e.title}<br>${e.shown}</span></li>`).join("");
  await page.setViewportSize({ width: 1600, height: 760 });
  await page.setContent(`<!doctype html><style>
    body{margin:0;width:1600px;height:760px;display:flex;align-items:center;justify-content:center;gap:34px;background:#f6f7fb;font-family:Arial,Helvetica,sans-serif;color:#1b2233}
    .flyer{width:430px;background:#fffdf5;border:1px solid #e6dfc6;box-shadow:0 18px 40px rgba(15,23,42,.14);padding:34px;transform:rotate(-2deg)}
    .flyer small{letter-spacing:.14em;text-transform:uppercase;color:#8a6d1d;font-weight:700}
    h2{margin:8px 0 20px;font-size:34px}
    ul{list-style:none;margin:0;padding:0;display:grid;gap:18px;font-size:19px;line-height:1.35}
    li b{display:block;font-size:16px;color:#526077}
    .ask{width:190px;text-align:center;font-size:21px;font-weight:700;color:#3b5bdb;line-height:1.35}
    .ask i{display:block;font-style:normal;font-size:60px;color:#f59f00}
    .bezel{background:#151a26;padding:11px;border-radius:18px;box-shadow:0 18px 40px rgba(15,23,42,.22)}
    img{display:block;width:780px;border-radius:8px}
  </style>
  <div class="flyer"><small>Example flyer</small><h2>Holiday Week at Maplewood Centre</h2><ul>${rows}</ul></div>
  <div class="ask">“Add these to our calendar.”<i>→</i></div>
  <div class="bezel"><img src="data:image/png;base64,${wall.toString("base64")}"></div>`);
  const beside = await page.screenshot();
  await webp(beside, "assistant-flyer");
  // The same picture for the card on /features/.
  await sharp(beside)
    .resize({ width: 1280 })
    .png({ compressionLevel: 9, palette: true })
    .toFile(join(root, "public", "features", "assistants.png"));

  // Settings, with the connection listed.
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto(`${BASE}/household/#settings/assistants`);
  const settings = page.locator("section[aria-labelledby=assistants-heading]");
  await settings.getByText("Disconnect").waitFor();
  await page.waitForTimeout(600);
  await webp(await settings.screenshot(), "assistant-settings");

  // What it added, on a phone.
  await page.setViewportSize(phone);
  for (const [tab, wait, name] of [
    ["more", "Gingerbread Workshop", "assistant-phone-calendar"],
    ["shopping", "Cranberries", "assistant-phone-shopping"],
  ]) {
    await page.goto(`${BASE}/family/#${tab}`);
    await page.reload();
    const item = page.getByText(wait).first();
    await item.waitFor();
    if (tab === "more") await item.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(600);
    await webp(await page.screenshot(), name);
  }
  await browser.close();
} finally {
  server.kill();
  rmSync(DB, { force: true });
}
