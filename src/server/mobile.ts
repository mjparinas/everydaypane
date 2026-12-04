import "server-only";

import { markChanged } from "./changes";
import { randomToken, sha256 } from "./crypto";
import { query, run } from "./db";

// Phones and tablets running the Everydaypane app (Melvin, 2026-11-27: "a capacitor app that's compatible with iOS
// iPad, Android tablet, with native support"). The app shows the live site, so a signed-in person registers the
// device from the page they're on (their own Clerk session). Registration hands back an app token that only the
// app's native side keeps (iOS App Group, Android private preferences): home-screen widgets and the home geofence
// call our API with it when no web page is open. Only its hash is stored, like display tokens.

export const MOBILE_PLATFORMS = ["ios", "android"] as const;
export type MobilePlatform = (typeof MOBILE_PLATFORMS)[number];

export const PUSH_ENVS = ["production", "sandbox"] as const;
export type PushEnv = (typeof PUSH_ENVS)[number];

/** Devices per household: plenty for a family, and a stop on a runaway registration loop. */
export const MAX_MOBILE_DEVICES = 30;

export interface MobileDevice {
  id: string;
  accountId: string;
  email: string;
  platform: MobilePlatform;
  name: string;
  pushToken: string | null;
  pushEnv: PushEnv;
  notifyMessages: boolean;
  notifyAlerts: boolean;
  /** A shared kitchen timer finishing (2026-12-03, from the retired `/api/family/push/` "timers" category). */
  notifyTimers: boolean;
  sharePresence: boolean;
  presence: "home" | "away" | null;
  /** When home or away last changed (not the last report), so the wall can say "left 2:10 PM". */
  presenceAt: number | null;
  /** The name on the wall's Who's Home; null until sharing is first switched on. */
  presenceName: string | null;
  /** Whether the wall shows when this person arrived or left (Melvin, 2026-12-04: an option to hide times). */
  presenceShowTime: boolean;
  createdAt: number;
  lastSeenAt: number;
}

type Row = {
  id: string;
  account_id: string;
  email: string;
  platform: string;
  name: string;
  push_token: string | null;
  push_env: string | null;
  notify_messages: number;
  notify_alerts: number;
  notify_timers: number | null;
  share_presence: number;
  presence: string | null;
  presence_at: number | null;
  presence_name: string | null;
  presence_show_time: number | null;
  created_at: number;
  last_seen_at: number;
};

const COLUMNS =
  "id, account_id, email, platform, name, push_token, push_env, notify_messages, notify_alerts, notify_timers, share_presence, presence, presence_at, presence_name, presence_show_time, created_at, last_seen_at";

function fromRow(r: Row): MobileDevice {
  return {
    id: r.id,
    accountId: r.account_id,
    email: r.email,
    platform: r.platform === "android" ? "android" : "ios",
    name: r.name,
    pushToken: r.push_token,
    pushEnv: r.push_env === "sandbox" ? "sandbox" : "production",
    notifyMessages: Boolean(Number(r.notify_messages)),
    notifyAlerts: Boolean(Number(r.notify_alerts)),
    notifyTimers: r.notify_timers === null ? true : Boolean(Number(r.notify_timers)),
    sharePresence: Boolean(Number(r.share_presence)),
    presence: r.presence === "home" || r.presence === "away" ? r.presence : null,
    presenceAt: r.presence_at === null ? null : Number(r.presence_at),
    presenceName: r.presence_name ?? null,
    presenceShowTime: r.presence_show_time === null ? true : Boolean(Number(r.presence_show_time)),
    createdAt: Number(r.created_at),
    lastSeenAt: Number(r.last_seen_at),
  };
}

export interface Registration {
  platform: MobilePlatform;
  name: string;
  pushToken: string | null;
  pushEnv: PushEnv;
}

export type RegisterResult = { ok: true; device: MobileDevice; appToken: string | null } | { ok: false; error: "full" };

/**
 * Registers this phone for the signed-in person, or updates it when the app already holds a token for one of their
 * devices (the push token changes after a reinstall or an OS update). A fresh app token is only handed out on a new
 * registration; an existing one is never shown again. A push token moves to the newest device that reports it, so a
 * phone that signed in twice never gets a notification twice.
 */
export async function registerMobileDevice(
  session: { accountId: string; email: string },
  input: Registration,
  existingToken: string | null,
  now = Date.now(),
): Promise<RegisterResult> {
  const existing = existingToken ? await deviceByToken(existingToken) : null;
  let device: MobileDevice;
  let appToken: string | null = null;
  if (existing && existing.accountId === session.accountId && existing.email === session.email) {
    await run("UPDATE mobile_devices SET platform = ?, name = ?, push_token = ?, push_env = ?, last_seen_at = ? WHERE id = ?", [
      input.platform,
      input.name,
      input.pushToken,
      input.pushEnv,
      now,
      existing.id,
    ]);
    device = {
      ...existing,
      platform: input.platform,
      name: input.name,
      pushToken: input.pushToken,
      pushEnv: input.pushEnv,
      lastSeenAt: now,
    };
  } else {
    // Someone else signed in on this phone: the old registration goes, so it stops getting their household's pushes.
    if (existing) await run("DELETE FROM mobile_devices WHERE id = ?", [existing.id]);
    const count = await query<{ n: number }>("SELECT COUNT(*) AS n FROM mobile_devices WHERE account_id = ?", [session.accountId]);
    if (Number(count[0]?.n ?? 0) >= MAX_MOBILE_DEVICES) return { ok: false, error: "full" };
    appToken = randomToken(32);
    const id = `mob_${randomToken(9)}`;
    await run(
      `INSERT INTO mobile_devices (id, account_id, email, platform, name, token_hash, push_token, push_env, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, session.accountId, session.email, input.platform, input.name, sha256(appToken), input.pushToken, input.pushEnv, now, now],
    );
    device = {
      id,
      accountId: session.accountId,
      email: session.email,
      platform: input.platform,
      name: input.name,
      pushToken: input.pushToken,
      pushEnv: input.pushEnv,
      notifyMessages: true,
      notifyAlerts: true,
      notifyTimers: true,
      sharePresence: false,
      presence: null,
      presenceAt: null,
      presenceName: null,
      presenceShowTime: true,
      createdAt: now,
      lastSeenAt: now,
    };
  }
  if (input.pushToken)
    await run("UPDATE mobile_devices SET push_token = NULL WHERE push_token = ? AND id <> ?", [input.pushToken, device.id]);
  return { ok: true, device, appToken };
}

/** The device an app token belongs to (widgets, geofence), touching its last-seen time at most once a minute. */
export async function deviceByToken(token: string, now = Date.now()): Promise<MobileDevice | null> {
  if (!token || token.length > 200) return null;
  const rows = await query<Row>(`SELECT ${COLUMNS} FROM mobile_devices WHERE token_hash = ?`, [sha256(token)]);
  const row = rows[0];
  if (!row) return null;
  if (now - Number(row.last_seen_at) > 60_000) await run("UPDATE mobile_devices SET last_seen_at = ? WHERE id = ?", [now, row.id]);
  return fromRow(row);
}

/** The app token from `Authorization: Bearer …`. */
export function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec(header.trim());
  return m?.[1] ?? null;
}

export async function deviceForRequest(req: Request): Promise<MobileDevice | null> {
  const token = bearerToken(req);
  return token ? deviceByToken(token) : null;
}

export async function mobileDevice(accountId: string, id: string): Promise<MobileDevice | null> {
  const rows = await query<Row>(`SELECT ${COLUMNS} FROM mobile_devices WHERE account_id = ? AND id = ?`, [accountId, id]);
  return rows[0] ? fromRow(rows[0]) : null;
}

export async function listMobileDevices(accountId: string): Promise<MobileDevice[]> {
  const rows = await query<Row>(`SELECT ${COLUMNS} FROM mobile_devices WHERE account_id = ? ORDER BY created_at`, [accountId]);
  return rows.map(fromRow);
}

export interface MobilePrefs {
  notifyMessages?: boolean;
  notifyAlerts?: boolean;
  notifyTimers?: boolean;
  sharePresence?: boolean;
  presenceName?: string;
  presenceShowTime?: boolean;
}

/** The wall's name for someone with no name of their own yet: their Clerk name, else the start of their email. */
export function defaultPresenceName(email: string, name?: string): string {
  const own = name?.trim();
  if (own) return own.split(/\s+/)[0]!.slice(0, 40);
  const local =
    (email.split("@")[0] ?? "")
      .replace(/[._+-]+/g, " ")
      .trim()
      .split(/\s+/)[0] ?? "";
  return local ? (local.charAt(0).toUpperCase() + local.slice(1)).slice(0, 40) : "Someone";
}

export async function updateMobilePrefs(
  accountId: string,
  id: string,
  prefs: MobilePrefs,
  fallbackName?: string,
): Promise<MobileDevice | null> {
  const device = await mobileDevice(accountId, id);
  if (!device) return null;
  const sharePresence = prefs.sharePresence ?? device.sharePresence;
  const typedName = prefs.presenceName?.trim().slice(0, 40);
  const next = {
    notifyMessages: prefs.notifyMessages ?? device.notifyMessages,
    notifyAlerts: prefs.notifyAlerts ?? device.notifyAlerts,
    notifyTimers: prefs.notifyTimers ?? device.notifyTimers,
    sharePresence,
    presenceName: typedName || device.presenceName || (sharePresence ? (fallbackName ?? defaultPresenceName(device.email)) : null),
    presenceShowTime: prefs.presenceShowTime ?? device.presenceShowTime,
  };
  // Turning presence sharing off forgets where the phone last was.
  const clearPresence = !next.sharePresence;
  await run(
    `UPDATE mobile_devices SET notify_messages = ?, notify_alerts = ?, notify_timers = ?, share_presence = ?, presence_name = ?, presence_show_time = ?${clearPresence ? ", presence = NULL, presence_at = NULL" : ""} WHERE id = ?`,
    [
      Number(next.notifyMessages),
      Number(next.notifyAlerts),
      Number(next.notifyTimers),
      Number(next.sharePresence),
      next.presenceName,
      Number(next.presenceShowTime),
      id,
    ],
  );
  if (
    next.sharePresence !== device.sharePresence ||
    next.presenceName !== device.presenceName ||
    next.presenceShowTime !== device.presenceShowTime
  )
    await markChanged(accountId, "presence");
  return { ...device, ...next, ...(clearPresence ? { presence: null, presenceAt: null } : {}) };
}

/** Signs a phone out of the app: its widgets and geofence stop working and it gets no more pushes. */
export async function removeMobileDevice(accountId: string, id: string): Promise<boolean> {
  const removed = (await run("DELETE FROM mobile_devices WHERE account_id = ? AND id = ?", [accountId, id])) > 0;
  if (removed) await markChanged(accountId, "presence");
  return removed;
}

/**
 * Whether the phone is home, from the app's home geofence. Ignored unless the person switched sharing on. The time
 * moves only when home or away changes, since the geofence also reports its current state each time it starts.
 */
export async function setPresence(device: MobileDevice, state: "home" | "away", now = Date.now()): Promise<boolean> {
  if (!device.sharePresence) return false;
  if (device.presence === state) return true;
  // The first report after switching sharing on is where the phone already was, not a change: no time to show.
  const at = device.presence === null ? null : now;
  await run("UPDATE mobile_devices SET presence = ?, presence_at = ? WHERE id = ?", [state, at, device.id]);
  await markChanged(device.accountId, "presence");
  return true;
}

export interface HomeAwayPerson {
  /** The person's email: the key that joins their phone and tablet, never sent to a wall. */
  memberKey: string;
  name: string;
  home: boolean;
  /** When they arrived or left; null when they hid times. */
  since: number | null;
}

/**
 * Everyone sharing from the app, one row per person: with a phone and a tablet both sharing, the one that changed
 * last speaks for them. Phones that haven't reported yet are left out.
 */
export async function homeAwayPeople(accountId: string): Promise<HomeAwayPerson[]> {
  const rows = await query<Row>(
    `SELECT ${COLUMNS} FROM mobile_devices WHERE account_id = ? AND share_presence = 1 AND presence IS NOT NULL`,
    [accountId],
  );
  const byPerson = new Map<string, MobileDevice>();
  for (const d of rows.map(fromRow)) {
    const had = byPerson.get(d.email);
    if (!had || (d.presenceAt ?? 0) > (had.presenceAt ?? 0)) byPerson.set(d.email, d);
  }
  return [...byPerson.values()]
    .map((d) => ({
      memberKey: d.email,
      name: d.presenceName?.trim() || defaultPresenceName(d.email),
      home: d.presence === "home",
      since: d.presenceShowTime ? d.presenceAt : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Forgets a push token APNs or FCM called dead, so we stop sending to it. */
export async function dropPushToken(token: string): Promise<void> {
  await run("UPDATE mobile_devices SET push_token = NULL WHERE push_token = ?", [token]);
}

/** What the page shows about this phone. Never the app token or the push token. */
export const publicDevice = (d: MobileDevice) => ({
  id: d.id,
  platform: d.platform,
  name: d.name,
  push: Boolean(d.pushToken),
  notifyMessages: d.notifyMessages,
  notifyAlerts: d.notifyAlerts,
  notifyTimers: d.notifyTimers,
  sharePresence: d.sharePresence,
  presence: d.presence,
  presenceAt: d.presenceAt,
  presenceName: d.presenceName,
  presenceShowTime: d.presenceShowTime,
});
