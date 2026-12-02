#!/usr/bin/env node
/**
 * Rasterise Everydaypane brand SVGs into favicons, Apple touch icons, PWA icons,
 * and the Capacitor iOS / Android app icons, splash screens and notification icon.
 * Sources live in public/brand/; web outputs go to public/icons/, public/ and src/app/;
 * native outputs go under mobile/ios and mobile/android.
 *
 *   node scripts/build-icons.mjs
 */
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const brand = path.join(root, "public/brand");
const iconsDir = path.join(root, "public/icons");
const publicDir = path.join(root, "public");
const appDir = path.join(root, "src/app");
const iosIconDir = path.join(root, "mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset");
const iosSplashDir = path.join(root, "mobile/ios/App/App/Assets.xcassets/Splash.imageset");
const androidRes = path.join(root, "mobile/android/app/src/main/res");

const mark = path.join(brand, "mark.svg");
const faviconSvg = path.join(brand, "favicon.svg");
const appleSvg = path.join(brand, "apple.svg");
const maskableSvg = path.join(brand, "maskable.svg");
const pinnedSvg = path.join(brand, "safari-pinned.svg");

/** Dark end of the mark gradient — adaptive icon / splash fill. */
const BRAND_BLUE = { r: 42, g: 55, b: 150 }; // #2a3796
const BRAND_BLUE_HEX = "#2a3796";
/** Accent used in email chrome and theme colourPrimary. */
const BRAND_ACCENT_HEX = "#3b5bdb";

/** Standard + Apple + PWA sizes from the rounded mark (UI, tabs, browser chrome). */
const MARK_SIZES = [16, 32, 48, 64, 96, 128, 192, 256, 512];

/** Full-bleed Apple home-screen sizes (iOS applies its own mask). */
const APPLE_SIZES = [
  { size: 120, name: "apple-touch-icon-120.png" }, // iPhone @2x
  { size: 152, name: "apple-touch-icon-152.png" }, // iPad
  { size: 167, name: "apple-touch-icon-167.png" }, // iPad Pro
  { size: 180, name: "apple-touch-icon-180.png" }, // iPhone @3x (primary)
];

const MASKABLE_SIZES = [192, 512];

/** Android legacy launcher icon (dp → px). */
const ANDROID_LAUNCHER = [
  { folder: "mipmap-mdpi", size: 48 },
  { folder: "mipmap-hdpi", size: 72 },
  { folder: "mipmap-xhdpi", size: 96 },
  { folder: "mipmap-xxhdpi", size: 144 },
  { folder: "mipmap-xxxhdpi", size: 192 },
];

/** Android adaptive foreground canvas is 108dp. */
const ANDROID_FOREGROUND = [
  { folder: "mipmap-mdpi", size: 108 },
  { folder: "mipmap-hdpi", size: 162 },
  { folder: "mipmap-xhdpi", size: 216 },
  { folder: "mipmap-xxhdpi", size: 324 },
  { folder: "mipmap-xxxhdpi", size: 432 },
];

/** Capacitor splash densities (portrait and landscape). */
const ANDROID_SPLASH = [
  { folder: "drawable-port-mdpi", width: 320, height: 480 },
  { folder: "drawable-port-hdpi", width: 480, height: 800 },
  { folder: "drawable-port-xhdpi", width: 720, height: 1280 },
  { folder: "drawable-port-xxhdpi", width: 960, height: 1600 },
  { folder: "drawable-port-xxxhdpi", width: 1280, height: 1920 },
  { folder: "drawable-land-mdpi", width: 480, height: 320 },
  { folder: "drawable-land-hdpi", width: 800, height: 480 },
  { folder: "drawable-land-xhdpi", width: 1280, height: 720 },
  { folder: "drawable-land-xxhdpi", width: 1600, height: 960 },
  { folder: "drawable-land-xxxhdpi", width: 1920, height: 1280 },
];

/** Status-bar notification glyph (white on transparent), 24dp. */
const ANDROID_NOTIFICATION = [
  { folder: "drawable-mdpi", size: 24 },
  { folder: "drawable-hdpi", size: 36 },
  { folder: "drawable-xhdpi", size: 48 },
  { folder: "drawable-xxhdpi", size: 72 },
  { folder: "drawable-xxxhdpi", size: 96 },
];

async function raster(svgPath, size, outPath, { flatten, background } = {}) {
  let pipeline = sharp(await readFile(svgPath), { density: Math.max(300, size * 4) }).resize(size, size, {
    fit: "fill",
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  });
  if (flatten) {
    // Apple touch / store icons must be opaque; iOS does not composite transparency well.
    pipeline = pipeline.flatten({ background: background ?? BRAND_BLUE });
  }
  await pipeline.png({ compressionLevel: 9 }).toFile(outPath);
}

async function rasterBuffer(svgPath, size, { flatten, background } = {}) {
  let pipeline = sharp(await readFile(svgPath), { density: Math.max(300, size * 4) }).resize(size, size, {
    fit: "fill",
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  });
  if (flatten) {
    pipeline = pipeline.flatten({ background: background ?? BRAND_BLUE });
  }
  return pipeline.png({ compressionLevel: 9 }).toBuffer();
}

/** Splash: brand-blue canvas with the mark centred at ~28% of the short side. */
async function splashPng(width, height, markBuf, markSize) {
  const left = Math.round((width - markSize) / 2);
  const top = Math.round((height - markSize) / 2);
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: BRAND_BLUE,
    },
  })
    .composite([{ input: markBuf, left, top }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Pack PNG buffers into a multi-size .ico (PNG-compressed entries, as modern browsers expect). */
function pngsToIco(entries) {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  let offset = headerSize;
  const dirs = [];
  for (const { size, png } of entries) {
    dirs.push({ size, png, offset });
    offset += png.length;
  }
  const buf = Buffer.alloc(offset);
  buf.writeUInt16LE(0, 0);
  buf.writeUInt16LE(1, 2);
  buf.writeUInt16LE(count, 4);
  let dirAt = 6;
  for (const { size, png, offset: off } of dirs) {
    buf.writeUInt8(size >= 256 ? 0 : size, dirAt);
    buf.writeUInt8(size >= 256 ? 0 : size, dirAt + 1);
    buf.writeUInt8(0, dirAt + 2);
    buf.writeUInt8(0, dirAt + 3);
    buf.writeUInt16LE(1, dirAt + 4);
    buf.writeUInt16LE(32, dirAt + 6);
    buf.writeUInt32LE(png.length, dirAt + 8);
    buf.writeUInt32LE(off, dirAt + 12);
    png.copy(buf, off);
    dirAt += 16;
  }
  return buf;
}

/** White silhouette for Android status-bar notifications (from the pinned-tab SVG). */
async function whiteSilhouette(size) {
  const raw = await sharp(await readFile(pinnedSvg), { density: Math.max(300, size * 24) })
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = raw;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 0;
    if (a > 0) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function writeWebIcons() {
  await mkdir(iconsDir, { recursive: true });

  for (const size of MARK_SIZES) {
    await raster(size <= 48 ? faviconSvg : mark, size, path.join(iconsDir, `icon-${size}.png`));
  }

  for (const { size, name } of APPLE_SIZES) {
    await raster(appleSvg, size, path.join(iconsDir, name), { flatten: true });
  }
  // Canonical names iOS looks for at the site root and Next's app/ convention.
  await copyFile(path.join(iconsDir, "apple-touch-icon-180.png"), path.join(iconsDir, "apple-touch-icon.png"));
  await copyFile(path.join(iconsDir, "apple-touch-icon-180.png"), path.join(publicDir, "apple-touch-icon.png"));
  await copyFile(path.join(iconsDir, "apple-touch-icon-180.png"), path.join(appDir, "apple-icon.png"));

  for (const size of MASKABLE_SIZES) {
    await raster(maskableSvg, size, path.join(iconsDir, `maskable-${size}.png`), { flatten: true });
  }

  // favicon.ico: 16 + 32 + 48 from the small-size SVG (with clock hands).
  const icoPngs = [];
  for (const size of [16, 32, 48]) {
    const png = await sharp(await readFile(faviconSvg), { density: 384 })
      .resize(size, size, { fit: "fill" })
      .png()
      .toBuffer();
    icoPngs.push({ size, png });
  }
  const ico = pngsToIco(icoPngs);
  await writeFile(path.join(appDir, "favicon.ico"), ico);
  await writeFile(path.join(publicDir, "favicon.ico"), ico);

  // Next.js and the display shell both serve the SVG favicon.
  await copyFile(faviconSvg, path.join(appDir, "icon.svg"));
  await copyFile(faviconSvg, path.join(publicDir, "icon.svg"));
}

async function writeMobileIcons() {
  await mkdir(iosIconDir, { recursive: true });
  await mkdir(iosSplashDir, { recursive: true });

  // iOS App Store / springboard: single 1024×1024 (Contents.json points at AppIcon-512@2x.png).
  await raster(appleSvg, 1024, path.join(iosIconDir, "AppIcon-512@2x.png"), { flatten: true });

  // iOS splash imageset (LaunchScreen uses Splash).
  const splashMarkSize = 768;
  const splashMark = await rasterBuffer(mark, splashMarkSize, { flatten: true });
  const iosSplash = await splashPng(2732, 2732, splashMark, splashMarkSize);
  for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await writeFile(path.join(iosSplashDir, name), iosSplash);
  }

  // Android legacy + round launchers (pre-API 26 and fallback).
  for (const { folder, size } of ANDROID_LAUNCHER) {
    const dir = path.join(androidRes, folder);
    await mkdir(dir, { recursive: true });
    const buf = await rasterBuffer(appleSvg, size, { flatten: true });
    await writeFile(path.join(dir, "ic_launcher.png"), buf);
    await writeFile(path.join(dir, "ic_launcher_round.png"), buf);
  }

  // Android adaptive foreground (maskable already keeps the mark in the centre ~70%).
  for (const { folder, size } of ANDROID_FOREGROUND) {
    const dir = path.join(androidRes, folder);
    await mkdir(dir, { recursive: true });
    await raster(maskableSvg, size, path.join(dir, "ic_launcher_foreground.png"), { flatten: true });
  }

  // Adaptive background colour (matches the mark’s dark blue).
  await writeFile(
    path.join(androidRes, "values/ic_launcher_background.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BRAND_BLUE_HEX}</color>\n</resources>\n`,
  );

  // Theme colours referenced by styles.xml (were missing).
  await writeFile(
    path.join(androidRes, "values/colors.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="colorPrimary">${BRAND_ACCENT_HEX}</color>\n    <color name="colorPrimaryDark">${BRAND_BLUE_HEX}</color>\n    <color name="colorAccent">${BRAND_ACCENT_HEX}</color>\n    <color name="splashBackground">${BRAND_BLUE_HEX}</color>\n</resources>\n`,
  );

  // Drop Capacitor’s default vector layers so adaptive icons only use our PNGs + colour.
  await rm(path.join(androidRes, "drawable-v24/ic_launcher_foreground.xml"), { force: true });
  await rm(path.join(androidRes, "drawable/ic_launcher_background.xml"), { force: true });

  // Splash screens: brand blue with centred mark.
  const defaultSplash = await splashPng(480, 320, await rasterBuffer(mark, 128, { flatten: true }), 128);
  await mkdir(path.join(androidRes, "drawable"), { recursive: true });
  await writeFile(path.join(androidRes, "drawable/splash.png"), defaultSplash);

  for (const { folder, width, height } of ANDROID_SPLASH) {
    const short = Math.min(width, height);
    const logo = Math.round(short * 0.28);
    const markBuf = await rasterBuffer(mark, logo, { flatten: true });
    const dir = path.join(androidRes, folder);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "splash.png"), await splashPng(width, height, markBuf, logo));
  }

  // White notification glyph for the status bar / FCM default icon.
  for (const { folder, size } of ANDROID_NOTIFICATION) {
    const dir = path.join(androidRes, folder);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "ic_stat_everydaypane.png"), await whiteSilhouette(size));
  }
}

async function main() {
  await writeWebIcons();
  await writeMobileIcons();
  console.log(
    `Icons written: ${MARK_SIZES.length} mark PNGs, ${APPLE_SIZES.length} Apple, ${MASKABLE_SIZES.length} maskable, favicon.ico, icon.svg; iOS AppIcon + splash; Android launchers, adaptive, splash, notification`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
