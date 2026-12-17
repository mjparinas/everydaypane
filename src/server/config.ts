import "server-only";

import { defaultConfig, defaultConfigForPlan } from "@/lib/config/defaults";
import { configSchema, type DashboardConfig } from "@/lib/config/schema";
import { unifyFamilyMembers } from "@/lib/familyPeople";

import { accountById, ensureAccountsSeeded, LEGACY_ACCOUNT_ID } from "./accounts";
import { pruneAvatarPhotos } from "./avatarPhotos";
import { choresPinSet } from "./chorePin";
import { pruneCountdownPhotos } from "./countdownPhotos";
import { query, run } from "./db";
import { publicHaUrl, sameHaUrl } from "./haUrl";
import { removePhotos } from "./library";
import { resetPopups } from "./popups";
import { setSecret } from "./secrets";

export interface StoredConfig {
  config: DashboardConfig;
  version: number;
  updatedAt: number;
  /** True when the stored JSON failed schema parse; `config` is a blank default for repair only. */
  corrupt?: boolean;
}

/** Thrown when saved settings exist but no longer parse — callers must not treat defaults as the live document. */
export class ConfigCorruptError extends Error {
  readonly accountId: string;
  readonly version: number;
  constructor(accountId: string, version: number) {
    super("The saved dashboard settings aren't valid");
    this.name = "ConfigCorruptError";
    this.accountId = accountId;
    this.version = version;
  }
}

/** Short-lived parsed configs so busy walls don't re-run zod on every feed poll. */
const CONFIG_CACHE_TTL_MS = 5_000;
const configCache = new Map<string, { at: number; value: StoredConfig }>();

export function forgetConfigCache(accountId?: string): void {
  if (accountId) configCache.delete(accountId);
  else configCache.clear();
}

async function emptyDefault(accountId: string): Promise<DashboardConfig> {
  const account = await accountById(accountId);
  return defaultConfigForPlan(account?.plan === "free" ? "free" : "paid");
}

/**
 * The saved dashboard for a household, or the default one before the first save.
 * Pass `repair: true` to get a blank default plus `corrupt: true` when the stored JSON is invalid (household editor),
 * instead of throwing — so Publish can write a valid document over the broken one.
 */
export async function loadConfig(accountId: string, opts: { repair?: boolean } = {}): Promise<StoredConfig> {
  await ensureAccountsSeeded();
  // Repair path and corrupt handling must always hit the DB; only cache clean parses.
  if (!opts.repair) {
    const hit = configCache.get(accountId);
    if (hit && Date.now() - hit.at < CONFIG_CACHE_TTL_MS) {
      return { ...hit.value, config: structuredClone(hit.value.config) };
    }
  }
  const rows = await query<{ json: string; version: number; updated_at: number }>(
    "SELECT json, version, updated_at FROM account_config WHERE account_id = ?",
    [accountId],
  );
  const row = rows[0];
  if (!row || row.json === "{}") {
    return {
      config: await emptyDefault(accountId),
      version: Number(row?.version ?? 0),
      updatedAt: Number(row?.updated_at ?? 0),
    };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(row.json) as unknown;
  } catch {
    return corruptConfig(accountId, Number(row.version), Number(row.updated_at), opts.repair);
  }
  const parsed = configSchema.safeParse(upgrade(raw));
  if (!parsed.success) {
    console.error("account_config invalid", accountId, parsed.error.issues.slice(0, 8));
    return corruptConfig(accountId, Number(row.version), Number(row.updated_at), opts.repair);
  }
  unifyFamilyMembers(parsed.data);
  const stored: StoredConfig = {
    config: parsed.data,
    version: Number(row.version),
    updatedAt: Number(row.updated_at),
  };
  configCache.set(accountId, { at: Date.now(), value: stored });
  return { ...stored, config: structuredClone(stored.config) };
}

async function corruptConfig(accountId: string, version: number, updatedAt: number, repair: boolean | undefined): Promise<StoredConfig> {
  if (!repair) throw new ConfigCorruptError(accountId, version);
  return {
    config: await emptyDefault(accountId),
    version,
    updatedAt,
    corrupt: true,
  };
}

export async function configVersion(accountId: string): Promise<number> {
  await ensureAccountsSeeded();
  const rows = await query<{ version: number }>("SELECT version FROM account_config WHERE account_id = ?", [accountId]);
  return Number(rows[0]?.version ?? 0);
}

export type SaveResult = { ok: true; version: number } | { ok: false; status: 409 | 422; error: string; issues?: unknown };

/**
 * Saves the whole document if `baseVersion` is still the latest (so two admin tabs can't silently overwrite each
 * other), bumping the version every display polls for.
 */
export async function saveConfig(accountId: string, input: unknown, baseVersion: number, now = Date.now()): Promise<SaveResult> {
  await ensureAccountsSeeded();
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) return { ok: false, status: 422, error: "The dashboard settings aren't valid", issues: parsed.error.issues };
  unifyFamilyMembers(parsed.data);
  // pinSet without a stored hash would lock uncheck/redeem; keep the flag aligned with the secret.
  if (parsed.data.chores.pinSet && !(await choresPinSet(accountId))) {
    parsed.data.chores.pinSet = false;
  }
  const haUrl = parsed.data.integrations.homeAssistant.url;
  if (haUrl && !publicHaUrl(haUrl)) {
    return { ok: false, status: 422, error: "Home Assistant needs a public https address." };
  }
  // Allow Publish to repair a corrupt document: load defaults for side effects, keep the real version for optimistic lock.
  const previous = await loadConfig(accountId, { repair: true });
  const json = JSON.stringify(parsed.data);
  let version: number | null = null;
  if (baseVersion === 0) {
    const inserted = await run(
      "INSERT INTO account_config (account_id, json, version, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT (account_id) DO NOTHING",
      [accountId, json, now],
    );
    if (inserted === 1) version = 1;
    else {
      // Row exists with version 0 from account create — upgrade in place when still at 0.
      const updated = await run("UPDATE account_config SET json = ?, version = 1, updated_at = ? WHERE account_id = ? AND version = 0", [
        json,
        now,
        accountId,
      ]);
      if (updated === 1) version = 1;
    }
  } else {
    const updated = await run(
      "UPDATE account_config SET json = ?, version = version + 1, updated_at = ? WHERE account_id = ? AND version = ?",
      [json, now, accountId, baseVersion],
    );
    if (updated === 1) version = baseVersion + 1;
  }
  if (version === null) return { ok: false, status: 409, error: "Someone else changed the dashboard. Reload to see their changes." };
  forgetConfigCache(accountId);
  // Side effects after the version bump must not fail the Publish: the wall already sees the new document.
  try {
    const prevHa = previous.config.integrations.homeAssistant.url;
    if (prevHa && !sameHaUrl(prevHa, haUrl)) {
      await setSecret(accountId, "homeAssistant.token", null, now);
      await setSecret(accountId, "homeAssistant.accessId", null, now);
      await setSecret(accountId, "homeAssistant.accessSecret", null, now);
    }
    const kept = new Set(parsed.data.integrations.photos.sources.filter((s) => s.kind === "library").map((s) => s.id));
    for (const source of previous.config.integrations.photos.sources) {
      if (source.kind === "library" && !kept.has(source.id)) await removePhotos(accountId, source.id);
    }
    // Message pop-ups switched off: every screen forgets its place, so switching them on again pops nothing old.
    if (previous.config.messagePopups.enabled && !parsed.data.messagePopups.enabled) await resetPopups(accountId);
    // Clear Immich keys when a source's address changes or the source is removed.
    for (const prev of previous.config.integrations.photos.sources) {
      if (prev.kind !== "immich") continue;
      const next = parsed.data.integrations.photos.sources.find((s) => s.id === prev.id);
      if (!next || next.kind !== "immich" || next.baseUrl !== prev.baseUrl) {
        await setSecret(accountId, `immich.${prev.id}`, null, now);
      }
    }
  } catch (error) {
    console.error("[config] post-save side effects", accountId, error);
  }
  // Birthday and anniversary photos no countdown date uses any more; a storage hiccup never fails the save.
  await pruneCountdownPhotos(accountId, parsed.data, now).catch(() => 0);
  await pruneAvatarPhotos(accountId, parsed.data, now).catch(() => 0);
  return { ok: true, version };
}

/**
 * Bumps the version without changing the document, so displays reload (e.g. Refresh displays). Returns the new
 * version so the household panel can keep its working copy in sync — otherwise the next Publish looks stale.
 * When `expectedVersion` is set, only bumps if that is still the latest (so Refresh cannot adopt a version onto a
 * draft that another editor already overwrote).
 */
export async function touchConfig(accountId: string, now = Date.now(), expectedVersion?: number): Promise<number | null> {
  await ensureAccountsSeeded();
  if (expectedVersion !== undefined) {
    const changed = await run("UPDATE account_config SET version = version + 1, updated_at = ? WHERE account_id = ? AND version = ?", [
      now,
      accountId,
      expectedVersion,
    ]);
    if (changed === 1) forgetConfigCache(accountId);
    return changed === 1 ? expectedVersion + 1 : null;
  }
  const changed = await run("UPDATE account_config SET version = version + 1, updated_at = ? WHERE account_id = ?", [now, accountId]);
  if (changed === 0) {
    await run("INSERT INTO account_config (account_id, json, version, updated_at) VALUES (?, ?, 1, ?)", [
      accountId,
      JSON.stringify(defaultConfig()),
      now,
    ]);
    forgetConfigCache(accountId);
    return 1;
  }
  forgetConfigCache(accountId);
  return await configVersion(accountId);
}

/** @deprecated Prefer loadConfig(accountId). Tests / health may use the grandfather household. */
export async function loadLegacyConfig(): Promise<StoredConfig> {
  await ensureAccountsSeeded();
  return loadConfig(LEGACY_ACCOUNT_ID);
}

/** Fills in sections added after a document was saved, from the defaults. */
export function upgrade(stored: unknown): unknown {
  if (typeof stored !== "object" || stored === null) return stored;
  const d = defaultConfig() as unknown as Record<string, unknown>;
  const s = stored as Record<string, unknown>;
  const out: Record<string, unknown> = { ...d, ...s };
  for (const k of ["integrations", "burnIn", "alerts", "schedule", "location", "school", "chores"]) {
    if (typeof s[k] === "object" && s[k] !== null) out[k] = { ...(d[k] as object), ...(s[k] as object) };
  }
  if (typeof out.integrations === "object" && out.integrations !== null) {
    const ig = out.integrations as Record<string, unknown>;
    const di = d.integrations as Record<string, unknown>;
    if (typeof ig.microsoft === "object" && ig.microsoft !== null) {
      const ms = ig.microsoft as Record<string, unknown>;
      const dm = di.microsoft as Record<string, unknown>;
      if (!Array.isArray(ms.todoLists)) ms.todoLists = dm.todoLists;
    } else ig.microsoft = di.microsoft;
    if (typeof ig.todoist !== "object" || ig.todoist === null) ig.todoist = di.todoist;
    if (typeof ig.smartHome !== "object" || ig.smartHome === null) ig.smartHome = di.smartHome;
    else {
      const sh = ig.smartHome as Record<string, unknown>;
      const dh = di.smartHome as Record<string, unknown>;
      if (typeof sh.tempest !== "object" || sh.tempest === null) sh.tempest = dh.tempest;
      if (typeof sh.weatherUnderground !== "object" || sh.weatherUnderground === null) sh.weatherUnderground = dh.weatherUnderground;
      if (typeof sh.menus !== "object" || sh.menus === null) sh.menus = dh.menus;
    }
    if (typeof ig.ynab !== "object" || ig.ynab === null) ig.ynab = di.ynab;
    if (typeof ig.trello !== "object" || ig.trello === null) ig.trello = di.trello;
    if (typeof ig.slack !== "object" || ig.slack === null) ig.slack = di.slack;
  }
  if (Array.isArray(out.views)) {
    out.views = out.views.map((view) => {
      if (typeof view !== "object" || view === null) return view;
      const v = view as Record<string, unknown>;
      if (!Array.isArray(v.widgets)) return view;
      return {
        ...v,
        widgets: v.widgets.map((widget) => {
          if (typeof widget !== "object" || widget === null) return widget;
          const w = { ...(widget as Record<string, unknown>) };
          if (w.type === "sunTimes" && "transparent" in w && !("showBackground" in w)) {
            w.showBackground = w.transparent !== true;
          }
          delete w.transparent;
          if ((w.type === "clock" || w.type === "date") && !("showBackground" in w)) {
            w.showBackground = false;
          }
          if (w.type === "shopping") {
            if (!("allowAdd" in w)) w.allowAdd = false;
            if (!("allowCheck" in w)) w.allowCheck = false;
            if (!("groupByCategory" in w)) w.groupByCategory = false;
          }
          if (w.type === "messages" && !("allowAdd" in w)) w.allowAdd = false;
          if (w.type === "tasks" && !("provider" in w)) w.provider = "google";
          if (w.type === "haEntity" && !("provider" in w)) w.provider = "homeAssistant";
          return w;
        }),
      };
    });
  }
  // Append built-in schemes added after this document was saved (edited copies keep their id and are left alone).
  if (Array.isArray(out.themes)) {
    const have = new Set(
      out.themes.map((t) => (typeof t === "object" && t !== null && "id" in t ? String((t as { id: unknown }).id) : "")),
    );
    const room = 30 - out.themes.length;
    if (room > 0) {
      const missing = (d.themes as { id: string }[]).filter((t) => !have.has(t.id)).slice(0, room);
      if (missing.length > 0) out.themes = [...out.themes, ...structuredClone(missing)];
    }
  }
  return out;
}
