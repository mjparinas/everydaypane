// Getting a phone photo ready to send (Settings › Photos and the family's phones): shrunk in the browser to at most
// 2048 px JPEG, so a 12 MB photo goes up as a few hundred KB under Vercel's request limit, and the day it was taken,
// read from its EXIF, so "On this day" on the photo frame knows it (photo frame polish, 2026-11-26).

export const UPLOAD_MAX_SIDE = 2048;

/**
 * Photo pickers on some computers hide HEIC files when the input only says `image/*`, because the system
 * does not list those files as pictures. Naming the types and extensions keeps iPhone photos choosable.
 */
export const PHOTO_ACCEPT = "image/*,image/heic,image/heif,image/heic-sequence,image/heif-sequence,.heic,.heif,.hif";
export const PHOTO_VIDEO_ACCEPT = `${PHOTO_ACCEPT},video/mp4,video/webm,video/quicktime,.mov,.mp4,.webm,.m4v`;

const HEIC_BRANDS = new Set(["heic", "heix", "heif", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);

/** True when the file starts with a HEIF brand used by iPhone photos. AVIF stays out. */
export function isHeicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  if (String.fromCharCode(bytes[4] ?? 0, bytes[5] ?? 0, bytes[6] ?? 0, bytes[7] ?? 0) !== "ftyp") return false;
  const brand = (at: number) =>
    String.fromCharCode(bytes[at] ?? 0, bytes[at + 1] ?? 0, bytes[at + 2] ?? 0, bytes[at + 3] ?? 0).toLowerCase();
  const major = brand(8);
  if (major === "avif" || major === "avis") return false;
  if (HEIC_BRANDS.has(major)) return true;
  const box = Math.min(bytes.length, ((bytes[0] ?? 0) << 24) | ((bytes[1] ?? 0) << 16) | ((bytes[2] ?? 0) << 8) | (bytes[3] ?? 0));
  for (let at = 16; at + 4 <= box; at += 4) if (HEIC_BRANDS.has(brand(at))) return true;
  return false;
}

/** The EXIF DateTimeOriginal (else DateTime) of a JPEG as YYYY-MM-DD, or null. Reads only the file's first 128 KB. */
export function exifDate(bytes: Uint8Array): string | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    const size = view.getUint16(at + 2);
    // APP1 with "Exif\0\0".
    if (marker === 0xe1 && String.fromCharCode(...bytes.subarray(at + 4, at + 8)) === "Exif") return tiffDate(view, at + 10);
    if (marker === 0xda) return null;
    at += 2 + size;
  }
  return null;
}

function tiffDate(view: DataView, base: number): string | null {
  if (base + 8 > view.byteLength) return null;
  const little = view.getUint16(base) === 0x4949;
  const u16 = (o: number) => view.getUint16(base + o, little);
  const u32 = (o: number) => view.getUint32(base + o, little);
  const read = (ifd: number, want: number): number | null => {
    if (base + ifd + 2 > view.byteLength) return null;
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (base + e + 12 > view.byteLength) return null;
      if (u16(e) === want) return u32(e + 8);
    }
    return null;
  };
  const text = (offset: number | null) => {
    if (offset === null || base + offset + 10 > view.byteLength) return null;
    let s = "";
    for (let i = 0; i < 10; i++) s += String.fromCharCode(view.getUint8(base + offset + i));
    const m = /^(\d{4}):(\d{2}):(\d{2})$/.exec(s);
    return m && m[1] !== "0000" ? `${m[1]}-${m[2]}-${m[3]}` : null;
  };
  try {
    const ifd0 = u32(4);
    const exif = read(ifd0, 0x8769);
    return (exif !== null ? text(read(exif, 0x9003)) : null) ?? text(read(ifd0, 0x0132));
  } catch {
    return null;
  }
}

/** The day a HEIC photo was taken, from an Exif block inside the file, or null. */
export function heicDate(bytes: Uint8Array): string | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i + 14 < bytes.length; i++) {
    if (
      bytes[i] !== 0x45 ||
      bytes[i + 1] !== 0x78 ||
      bytes[i + 2] !== 0x69 ||
      bytes[i + 3] !== 0x66 ||
      bytes[i + 4] !== 0 ||
      bytes[i + 5] !== 0
    )
      continue;
    const date = tiffDate(view, i + 6);
    if (date) return date;
    // Some HEIF Exif items put a 4-byte offset before the TIFF header.
    if (i + 10 < bytes.length) {
      const shifted = tiffDate(view, i + 10);
      if (shifted) return shifted;
    }
  }
  return null;
}

async function bitmapOf(source: Blob): Promise<ImageBitmap> {
  return createImageBitmap(source, { imageOrientation: "from-image" });
}

/** Draws a chosen picture. HEIC is decoded here when the browser cannot, then shrunk like any other photo. */
export async function decodePicture(file: Blob): Promise<ImageBitmap> {
  const head = new Uint8Array(await file.slice(0, 128).arrayBuffer());
  if (!isHeicBytes(head)) return bitmapOf(file);
  try {
    const bitmap = await bitmapOf(file);
    if (bitmap.width > 0 && bitmap.height > 0) return bitmap;
    bitmap.close();
  } catch {
    // Chrome, Firefox and Edge cannot draw HEIC, so the photo is converted before it is shrunk.
  }
  const { heicTo } = await import("heic-to/csp");
  return heicTo({ blob: file, type: "bitmap" });
}

export async function takenOn(file: Blob): Promise<string | null> {
  const head = new Uint8Array(await file.slice(0, 128 * 1024).arrayBuffer());
  return isHeicBytes(head) ? heicDate(new Uint8Array(await file.arrayBuffer())) : exifDate(head);
}

export async function prepareUpload(
  file: Blob,
  takenDate?: string | null,
): Promise<{ blob: Blob; w: number; h: number; taken: string | null }> {
  const taken = takenDate === undefined ? await takenOn(file) : takenDate;
  const bitmap = await decodePicture(file);
  const k = Math.min(1, UPLOAD_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("Couldn't read that picture");
  return { blob, w, h, taken };
}

export const isPicture = (f: File) => f.type.startsWith("image/") || /\.(heic|heif|hif|jpe?g|png|webp|gif|avif)$/i.test(f.name);

/** Shrinks a chosen picture to a JPEG, including HEIC photos from an iPhone. */
export async function shrinkPicture(file: Blob, maxSide = UPLOAD_MAX_SIDE): Promise<{ blob: Blob; w: number; h: number }> {
  const bitmap = await decodePicture(file);
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("Couldn't read that picture");
  return { blob, w, h };
}
