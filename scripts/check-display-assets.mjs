// The wall loads gitignored files from public/display/ and public/fonts/ (scripts/build-display.mjs).
// Fail before a Cloudflare deploy if those files are missing, so a clean checkout cannot ship a blank kitchen screen.
import { existsSync, statSync } from "node:fs";

const FILES = [
  "public/display/display.js",
  "public/display/display.css",
  "public/display/sw.js",
  "public/display/ttsPiper.js",
  "public/display/ecoflow.js",
  "public/display/internet.js",
  "public/display/unifi.js",
  "public/display/whiteboard.js",
  "public/display/wildfires.js",
  "public/display/windy.js",
  "public/display/haEntity.js",
  "public/display/oura.js",
  "public/display/airthings.js",
  "public/display/laundry.js",
  "public/display/drivebc.js",
  "public/display/snow.js",
  "public/display/rivers.js",
  "public/display/schoolDays.js",
  "public/display/borderWait.js",
  "public/display/gasPrices.js",
  "public/display/rachio.js",
  "public/display/packages.js",
  "public/display/blueRiiot.js",
  "public/display/tides.js",
  "public/display/moon.js",
  "public/display/aurora.js",
  "public/display/onThisDay.js",
  "public/display/brief.js",
  "public/fonts/inter.woff2",
  "public/fonts/manrope.woff2",
  "public/fonts/space-grotesk.woff2",
  "public/fonts/outfit.woff2",
  "public/fonts/dm-sans.woff2",
  "public/fonts/literata.woff2",
];

const missing = FILES.filter((file) => !existsSync(file) || statSync(file).size === 0);
if (missing.length) {
  console.error("Kitchen display assets are missing. Run `npm run build:display` before deploying.");
  for (const file of missing) console.error(`  ✗ ${file}`);
  process.exit(1);
}
console.log(`✓ ${FILES.length} kitchen display assets present`);
