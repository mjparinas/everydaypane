// After a production deploy, confirm the wall's script, stylesheet and fonts are actually served.
// A 404 HTML page here is what leaves the kitchen display blank.
const origin = (process.env.DISPLAY_ASSET_ORIGIN || "https://www.everydaypane.com").replace(/\/$/, "");
const PATHS = ["/display/display.js", "/display/display.css", "/display/sw.js", "/fonts/inter.woff2", "/fonts/manrope.woff2"];
const ATTEMPTS = 8;
const WAIT_MS = 3000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function looksLikeHtml(contentType, body) {
  return /text\/html/i.test(contentType) || /^\s*</.test(body);
}

async function check(path) {
  const res = await fetch(`${origin}${path}`, { redirect: "manual", headers: { "cache-control": "no-cache" } });
  const type = res.headers.get("content-type") || "";
  const body = await res.text();
  if (res.status !== 200) return `${path}: HTTP ${res.status}`;
  if (looksLikeHtml(type, body)) return `${path}: got HTML (${type || "no content-type"})`;
  if (!body.length) return `${path}: empty body`;
  return null;
}

let lastErrors = PATHS.map((path) => `${path}: not checked`);
for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  lastErrors = (await Promise.all(PATHS.map(async (path) => check(path)))).filter(Boolean);
  if (!lastErrors.length) {
    console.log(`✓ kitchen display assets live at ${origin}`);
    process.exit(0);
  }
  console.error(`attempt ${attempt}/${ATTEMPTS}:`);
  for (const error of lastErrors) console.error(`  ✗ ${error}`);
  if (attempt < ATTEMPTS) await sleep(WAIT_MS);
}
process.exit(1);
