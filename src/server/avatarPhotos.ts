import "server-only";

import type { DashboardConfig } from "@/lib/config/schema";
import { avatarPhotoIds } from "@/lib/familyPeople";

import { query } from "./db";
import { libraryImage, removePhotos } from "./library";

// Face photos for calendar people and chore people. They live in the private photo store under one reserved source,
// and a display gets one only while the saved settings name it. The admin preview may show any of the household's own.

export const AVATAR_SOURCE = "avatar";
export const AVATAR_PHOTO_SIDE = 256;
const ORPHAN_GRACE_MS = 24 * 3600_000;

async function pathnameOf(accountId: string, id: string): Promise<string | null> {
  const [row] = await query<{ pathname: string }>("SELECT pathname FROM photos WHERE account_id = ? AND source_id = ? AND id = ?", [
    accountId,
    AVATAR_SOURCE,
    id,
  ]);
  return row?.pathname ?? null;
}

export async function avatarPhoto(accountId: string, config: DashboardConfig, id: string, preview: boolean): Promise<Response | null> {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(id)) return null;
  if (!preview && !avatarPhotoIds(config).has(id)) return null;
  const pathname = await pathnameOf(accountId, id);
  return pathname ? libraryImage(pathname) : null;
}

export async function pruneAvatarPhotos(accountId: string, config: DashboardConfig, now = Date.now()): Promise<number> {
  const keep = avatarPhotoIds(config);
  const rows = await query<{ id: string }>("SELECT id FROM photos WHERE account_id = ? AND source_id = ? AND added_at < ?", [
    accountId,
    AVATAR_SOURCE,
    now - ORPHAN_GRACE_MS,
  ]);
  let removed = 0;
  for (const r of rows) if (!keep.has(r.id)) removed += await removePhotos(accountId, AVATAR_SOURCE, r.id);
  return removed;
}
