import "server-only";

import { del, get, put } from "@vercel/blob";

import { markChanged } from "./changes";
import { randomToken } from "./crypto";
import { query, run } from "./db";

// The photo library (Melvin, 2026-11-17, after Amazon turned our server away): photos uploaded from the admin panel or
// picked in Google Photos, kept in a private Vercel Blob store (everydaypane-photos, BLOB_READ_WRITE_TOKEN) with a row
// each in the photos table. Pictures are stored once at no more than 2048 px on the long side as JPEG (uploads are
// shrunk in the admin's browser, Google sends that size), which is plenty for a 1920 × 1080 screen. Blobs are private:
// a display only ever gets them through our photo route.

export const MAX_SIDE = 2048;
export const MAX_BYTES = 4 * 1024 * 1024;
export const MAX_PER_SOURCE = 3000;
export const MAX_VIDEO_BYTES = 48 * 1024 * 1024;
export const VIDEO_CHUNK_BYTES = 3 * 1024 * 1024;

export interface LibraryPhoto {
  id: string;
  pathname: string;
  w: number;
  h: number;
  taken: string | null;
  origin: "upload" | "google";
  kind: "image" | "video";
}

export const blobConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

/** JPEG, PNG or WebP by the first bytes; anything else isn't stored. */
export function storedType(b: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  return null;
}

/** MP4 or MOV by the `ftyp` box, WebM by its header; anything else isn't stored. */
export function storedVideoType(b: Uint8Array): "video/mp4" | "video/webm" | "video/quicktime" | null {
  if (b.length >= 12 && String.fromCharCode(b[4] ?? 0, b[5] ?? 0, b[6] ?? 0, b[7] ?? 0) === "ftyp") {
    const brand = String.fromCharCode(b[8] ?? 0, b[9] ?? 0, b[10] ?? 0, b[11] ?? 0);
    return brand.startsWith("qt") ? "video/quicktime" : "video/mp4";
  }
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "video/webm";
  return null;
}

export type AddResult = { ok: true; photo: LibraryPhoto } | { ok: false; reason: string };

export async function addPhoto(
  accountId: string,
  sourceId: string,
  bytes: Uint8Array,
  meta: { w: number; h: number; taken?: string | null; origin: "upload" | "google"; originId?: string; addedBy?: string },
  now = Date.now(),
): Promise<AddResult> {
  const type = storedType(bytes);
  if (!type) return { ok: false, reason: "Not a JPEG, PNG or WebP picture" };
  if (bytes.byteLength > MAX_BYTES) return { ok: false, reason: "Bigger than 4 MB" };
  if (meta.originId) {
    const dup = await query("SELECT id FROM photos WHERE account_id = ? AND source_id = ? AND origin_id = ?", [
      accountId,
      sourceId,
      meta.originId,
    ]);
    if (dup.length) return { ok: false, reason: "Already added" };
  }
  const [count] = await query<{ n: number }>("SELECT COUNT(*) AS n FROM photos WHERE account_id = ? AND source_id = ?", [
    accountId,
    sourceId,
  ]);
  if (Number(count?.n ?? 0) >= MAX_PER_SOURCE) return { ok: false, reason: `This album is full (${MAX_PER_SOURCE} photos)` };

  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sourceId)) return { ok: false, reason: "Bad album id" };
  const id = randomToken(12);
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  // accountId prefix keeps households out of each other's blob namespace (legacy rows keep their old pathname).
  const pathname = `photos/${accountId}/${sourceId}/${id}.${ext}`;
  await put(pathname, Buffer.from(bytes), { access: "private", contentType: type, addRandomSuffix: false });
  const photo: LibraryPhoto = {
    id,
    pathname,
    w: Math.max(0, Math.round(meta.w)),
    h: Math.max(0, Math.round(meta.h)),
    taken: meta.taken && /^\d{4}-\d{2}-\d{2}/.test(meta.taken) ? meta.taken.slice(0, 10) : null,
    origin: meta.origin,
    kind: "image",
  };
  await run(
    "INSERT INTO photos (id, account_id, source_id, pathname, w, h, taken, origin, origin_id, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, accountId, sourceId, pathname, photo.w, photo.h, photo.taken, photo.origin, meta.originId ?? null, now, meta.addedBy ?? null],
  );
  await markChanged(accountId, "photos");
  return { ok: true, photo };
}

export async function addVideo(
  accountId: string,
  sourceId: string,
  bytes: Uint8Array,
  meta: { w: number; h: number; taken?: string | null },
  now = Date.now(),
): Promise<AddResult> {
  const type = storedVideoType(bytes);
  if (!type) return { ok: false, reason: "Not an MP4, MOV or WebM video" };
  if (bytes.byteLength > MAX_VIDEO_BYTES) return { ok: false, reason: "Bigger than 48 MB" };
  const [count] = await query<{ n: number }>("SELECT COUNT(*) AS n FROM photos WHERE account_id = ? AND source_id = ?", [
    accountId,
    sourceId,
  ]);
  if (Number(count?.n ?? 0) >= MAX_PER_SOURCE) return { ok: false, reason: `This album is full (${MAX_PER_SOURCE} photos)` };
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sourceId)) return { ok: false, reason: "Bad album id" };

  const id = randomToken(12);
  const ext = type === "video/webm" ? "webm" : type === "video/quicktime" ? "mov" : "mp4";
  const pathname = `photos/${accountId}/${sourceId}/${id}.${ext}`;
  await put(pathname, Buffer.from(bytes), { access: "private", contentType: type, addRandomSuffix: false });
  const photo: LibraryPhoto = {
    id,
    pathname,
    w: Math.max(0, Math.round(meta.w)),
    h: Math.max(0, Math.round(meta.h)),
    taken: meta.taken && /^\d{4}-\d{2}-\d{2}/.test(meta.taken) ? meta.taken.slice(0, 10) : null,
    origin: "upload",
    kind: "video",
  };
  await run(
    "INSERT INTO photos (id, account_id, source_id, pathname, w, h, taken, origin, origin_id, added_at, added_by, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [id, accountId, sourceId, pathname, photo.w, photo.h, photo.taken, photo.origin, null, now, null, "video"],
  );
  await markChanged(accountId, "photos");
  return { ok: true, photo };
}

export async function listLibrary(accountId: string, sourceId: string): Promise<LibraryPhoto[]> {
  const rows = await query<{
    id: string;
    pathname: string;
    w: number;
    h: number;
    taken: string | null;
    origin: string;
    kind: string | null;
  }>("SELECT id, pathname, w, h, taken, origin, kind FROM photos WHERE account_id = ? AND source_id = ? ORDER BY added_at DESC LIMIT ?", [
    accountId,
    sourceId,
    MAX_PER_SOURCE,
  ]);
  return rows.map((r) => ({
    id: r.id,
    pathname: r.pathname,
    w: Number(r.w),
    h: Number(r.h),
    taken: r.taken,
    origin: r.origin === "google" ? "google" : "upload",
    kind: r.kind === "video" ? "video" : "image",
  }));
}

function videoRange(bytes: Uint8Array, range: string, headers: Record<string, string>): Response {
  const size = bytes.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m) return new Response(Buffer.from(bytes), { headers });
  let start = m[1] ? Number(m[1]) : 0;
  let end = m[2] ? Number(m[2]) : size - 1;
  if (!m[1] && m[2]) {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  }
  if (!(start >= 0 && end >= start && start < size)) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  end = Math.min(end, size - 1);
  return new Response(Buffer.from(bytes.subarray(start, end + 1)), {
    status: 206,
    headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
  });
}

/** A stored picture or video, straight from the private store. */
export async function libraryImage(pathname: string, range?: string | null): Promise<Response | null> {
  const r = await get(pathname, { access: "private" });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  const type = r.blob.contentType ?? "image/jpeg";
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Cache-Control": "private, max-age=604800, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  if (type.startsWith("video/")) {
    headers["Accept-Ranges"] = "bytes";
    if (range) return videoRange(new Uint8Array(await new Response(r.stream).arrayBuffer()), range, headers);
  }
  return new Response(r.stream, { headers });
}

async function blobBytes(pathname: string): Promise<Uint8Array | null> {
  const r = await get(pathname, { access: "private" });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return new Uint8Array(await new Response(r.stream).arrayBuffer());
}

const uploadIdOk = (id: string) => /^[A-Za-z0-9_-]{8,40}$/.test(id);

interface VideoMeta {
  accountId: string;
  sourceId: string;
  parts: number;
  bytes: number;
  w: number;
  h: number;
  taken: string | null;
}

export async function startVideoUpload(
  accountId: string,
  sourceId: string,
  meta: { bytes: number; w: number; h: number; taken?: string | null },
): Promise<{ ok: true; id: string; chunkBytes: number } | { ok: false; reason: string }> {
  if (!(meta.bytes > 0 && meta.bytes <= MAX_VIDEO_BYTES)) return { ok: false, reason: "Videos can be up to 48 MB" };
  const parts = Math.ceil(meta.bytes / VIDEO_CHUNK_BYTES);
  if (parts < 1 || parts > 20) return { ok: false, reason: "That video is too large" };
  const id = randomToken(12);
  const body: VideoMeta = {
    accountId,
    sourceId,
    parts,
    bytes: meta.bytes,
    w: meta.w,
    h: meta.h,
    taken: meta.taken && /^\d{4}-\d{2}-\d{2}/.test(meta.taken) ? meta.taken.slice(0, 10) : null,
  };
  await put(`video-parts/${accountId}/${id}/meta.json`, JSON.stringify(body), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
  });
  return { ok: true, id, chunkBytes: VIDEO_CHUNK_BYTES };
}

async function readVideoMeta(accountId: string, uploadId: string): Promise<VideoMeta | null> {
  if (!uploadIdOk(uploadId)) return null;
  const bytes = await blobBytes(`video-parts/${accountId}/${uploadId}/meta.json`);
  if (!bytes) return null;
  try {
    const meta = JSON.parse(new TextDecoder().decode(bytes)) as VideoMeta;
    if (meta.accountId !== accountId) return null;
    return meta;
  } catch {
    return null;
  }
}

export async function putVideoPart(
  accountId: string,
  uploadId: string,
  index: number,
  bytes: Uint8Array,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const meta = await readVideoMeta(accountId, uploadId);
  if (!meta) return { ok: false, reason: "That upload has expired. Try again." };
  if (!Number.isInteger(index) || index < 0 || index >= meta.parts) return { ok: false, reason: "Bad video piece" };
  if (!bytes.byteLength || bytes.byteLength > VIDEO_CHUNK_BYTES) return { ok: false, reason: "Bad video piece" };
  await put(`video-parts/${accountId}/${uploadId}/${index}`, Buffer.from(bytes), {
    access: "private",
    contentType: "application/octet-stream",
    addRandomSuffix: false,
  });
  return { ok: true };
}

export async function finishVideoUpload(accountId: string, uploadId: string): Promise<AddResult> {
  const meta = await readVideoMeta(accountId, uploadId);
  if (!meta) return { ok: false, reason: "That upload has expired. Try again." };
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (let i = 0; i < meta.parts; i++) {
    const part = await blobBytes(`video-parts/${accountId}/${uploadId}/${i}`);
    if (!part) return { ok: false, reason: "The video didn't finish uploading. Try again." };
    chunks.push(part);
    total += part.byteLength;
  }
  if (total !== meta.bytes) return { ok: false, reason: "The video didn't finish uploading. Try again." };
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const part of chunks) {
    bytes.set(part, at);
    at += part.byteLength;
  }
  const added = await addVideo(accountId, meta.sourceId, bytes, { w: meta.w, h: meta.h, taken: meta.taken });
  await del([
    `video-parts/${accountId}/${uploadId}/meta.json`,
    ...Array.from({ length: meta.parts }, (_, i) => `video-parts/${accountId}/${uploadId}/${i}`),
  ]).catch(() => undefined);
  return added;
}

/** Removes one photo, or with no id every photo of a source. */
export async function removePhotos(accountId: string, sourceId: string, photoId?: string): Promise<number> {
  const rows = await query<{ id: string; pathname: string }>(
    photoId
      ? "SELECT id, pathname FROM photos WHERE account_id = ? AND source_id = ? AND id = ?"
      : "SELECT id, pathname FROM photos WHERE account_id = ? AND source_id = ?",
    photoId ? [accountId, sourceId, photoId] : [accountId, sourceId],
  );
  if (!rows.length) return 0;
  for (let i = 0; i < rows.length; i += 100) await del(rows.slice(i, i + 100).map((r) => r.pathname));
  await run(
    photoId
      ? "DELETE FROM photos WHERE account_id = ? AND source_id = ? AND id = ?"
      : "DELETE FROM photos WHERE account_id = ? AND source_id = ?",
    photoId ? [accountId, sourceId, photoId] : [accountId, sourceId],
  );
  await markChanged(accountId, "photos");
  return rows.length;
}

/** Who added a photo from a phone (`familyEditorKey`), or null for the admin's uploads and Google picks. */
export async function photoAddedBy(accountId: string, sourceId: string, photoId: string): Promise<string | null | undefined> {
  const [row] = await query<{ added_by: string | null }>("SELECT added_by FROM photos WHERE account_id = ? AND source_id = ? AND id = ?", [
    accountId,
    sourceId,
    photoId,
  ]);
  return row ? row.added_by : undefined;
}
