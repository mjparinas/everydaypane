import "server-only";

import { randomBytes } from "node:crypto";

import { markChanged } from "./changes";
import { query, run } from "./db";
import { env } from "./env";

// Phone GPS presence for Who's home (Melvin, 2026-11-29). Additive to Home Assistant person trackers.
// Named places (home, school, …) win; otherwise reverse-geocode to a nearest intersection / road label.

export type PresencePlace = {
  id: string;
  label: string;
  lat: number;
  lon: number;
  radiusM: number;
  kind: "home" | "school" | "work" | "custom";
};

export type PresenceMember = {
  memberKey: string;
  displayName: string;
  lat: number;
  lon: number;
  accuracyM: number | null;
  placeId: string | null;
  placeLabel: string;
  home: boolean;
  updatedAt: number;
};

const haversineM = (aLat: number, aLon: number, bLat: number, bLon: number): number => {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
};

type PlaceRow = {
  id: string;
  label: string;
  lat: number;
  lon: number;
  radius_m: number | bigint;
  kind: string;
};

type PresenceRow = {
  member_key: string;
  display_name: string;
  lat: number;
  lon: number;
  accuracy_m: number | null;
  place_id: string | null;
  place_label: string;
  home: number | bigint;
  updated_at: number | bigint;
};

export async function listPresencePlaces(accountId: string): Promise<PresencePlace[]> {
  const rows = await query<PlaceRow>(
    "SELECT id, label, lat, lon, radius_m, kind FROM account_presence_places WHERE account_id = ? ORDER BY label",
    [accountId],
  );
  return rows.map((r) => ({
    id: r.id,
    label: r.label,
    lat: r.lat,
    lon: r.lon,
    radiusM: Number(r.radius_m),
    kind: (r.kind === "home" || r.kind === "school" || r.kind === "work" ? r.kind : "custom") as PresencePlace["kind"],
  }));
}

export async function upsertPresencePlace(
  accountId: string,
  input: { id?: string; label: string; lat: number; lon: number; radiusM: number; kind: PresencePlace["kind"] },
  now = Date.now(),
): Promise<PresencePlace> {
  const id = input.id?.trim() || randomBytes(8).toString("hex");
  const label = input.label.trim().slice(0, 40) || "Place";
  const radiusM = Math.max(50, Math.min(2000, Math.round(input.radiusM)));
  await run(
    `INSERT INTO account_presence_places (id, account_id, label, lat, lon, radius_m, kind, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       label = excluded.label,
       lat = excluded.lat,
       lon = excluded.lon,
       radius_m = excluded.radius_m,
       kind = excluded.kind,
       updated_at = excluded.updated_at`,
    [id, accountId, label, input.lat, input.lon, radiusM, input.kind, now],
  );
  return { id, label, lat: input.lat, lon: input.lon, radiusM, kind: input.kind };
}

export async function deletePresencePlace(accountId: string, id: string): Promise<boolean> {
  return (await run("DELETE FROM account_presence_places WHERE account_id = ? AND id = ?", [accountId, id])) > 0;
}

/** Ensures a Home place exists from the dashboard location (idempotent). */
export async function ensureHomePlace(
  accountId: string,
  home: { name: string; latitude: number; longitude: number },
  now = Date.now(),
): Promise<void> {
  const places = await listPresencePlaces(accountId);
  if (places.some((p) => p.kind === "home")) return;
  await upsertPresencePlace(
    accountId,
    {
      label: home.name.trim() || "Home",
      lat: home.latitude,
      lon: home.longitude,
      radiusM: 120,
      kind: "home",
    },
    now,
  );
}

export function matchPlace(lat: number, lon: number, places: PresencePlace[]): PresencePlace | null {
  let best: PresencePlace | null = null;
  let bestDist = Infinity;
  for (const p of places) {
    const d = haversineM(lat, lon, p.lat, p.lon);
    if (d <= p.radiusM && d < bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

/** TomTom reverse geocode → nearest intersection / road; falls back to lat,lon. */
export async function reverseLabel(lat: number, lon: number): Promise<string> {
  const key = env.tomtomKey();
  if (!key) return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  try {
    const url = `https://api.tomtom.com/search/2/reverseGeocode/${lat},${lon}.json?key=${encodeURIComponent(key)}&returnSpeedLimit=false`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
    const raw = (await res.json()) as {
      addresses?: { address?: { streetName?: string; streetNumber?: string; municipality?: string; freeformAddress?: string } }[];
    };
    const a = raw.addresses?.[0]?.address;
    if (!a) return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
    if (a.streetName && a.municipality) {
      const street = a.streetNumber ? `${a.streetNumber} ${a.streetName}` : a.streetName;
      return `${street} & near ${a.municipality}`.slice(0, 80);
    }
    return (a.freeformAddress || `${lat.toFixed(3)}, ${lon.toFixed(3)}`).slice(0, 80);
  } catch {
    return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
  }
}

export async function reportPresence(
  accountId: string,
  input: { memberKey: string; displayName: string; lat: number; lon: number; accuracyM?: number | null },
  now = Date.now(),
): Promise<PresenceMember> {
  const places = await listPresencePlaces(accountId);
  const place = matchPlace(input.lat, input.lon, places);
  const placeLabel = place?.label ?? (await reverseLabel(input.lat, input.lon));
  const home = place?.kind === "home";
  await run(
    `INSERT INTO account_presence (account_id, member_key, display_name, lat, lon, accuracy_m, place_id, place_label, home, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(account_id, member_key) DO UPDATE SET
       display_name = excluded.display_name,
       lat = excluded.lat,
       lon = excluded.lon,
       accuracy_m = excluded.accuracy_m,
       place_id = excluded.place_id,
       place_label = excluded.place_label,
       home = excluded.home,
       updated_at = excluded.updated_at`,
    [
      accountId,
      input.memberKey,
      input.displayName.trim().slice(0, 40) || "Someone",
      input.lat,
      input.lon,
      input.accuracyM ?? null,
      place?.id ?? null,
      placeLabel,
      home ? 1 : 0,
      now,
    ],
  );
  await markChanged(accountId, "presence");
  return {
    memberKey: input.memberKey,
    displayName: input.displayName.trim().slice(0, 40) || "Someone",
    lat: input.lat,
    lon: input.lon,
    accuracyM: input.accuracyM ?? null,
    placeId: place?.id ?? null,
    placeLabel,
    home,
    updatedAt: now,
  };
}

export async function clearPresence(accountId: string, memberKey: string): Promise<void> {
  await run("DELETE FROM account_presence WHERE account_id = ? AND member_key = ?", [accountId, memberKey]);
  await markChanged(accountId, "presence");
}

const STALE_MS = 30 * 60_000;

export async function listPresenceMembers(accountId: string, now = Date.now()): Promise<PresenceMember[]> {
  const rows = await query<PresenceRow>(
    "SELECT member_key, display_name, lat, lon, accuracy_m, place_id, place_label, home, updated_at FROM account_presence WHERE account_id = ?",
    [accountId],
  );
  return rows
    .map((r) => ({
      memberKey: r.member_key,
      displayName: r.display_name,
      lat: r.lat,
      lon: r.lon,
      accuracyM: r.accuracy_m,
      placeId: r.place_id,
      placeLabel: r.place_label,
      home: Number(r.home) === 1,
      updatedAt: Number(r.updated_at),
    }))
    .filter((m) => now - m.updatedAt < STALE_MS)
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}
