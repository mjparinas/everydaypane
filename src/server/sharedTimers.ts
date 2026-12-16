import "server-only";

import { randomBytes } from "node:crypto";

import { addTime, isDone, pauseTimer, resumeTimer, type KitchenTimer } from "@/lib/timers";

import { query, run } from "./db";
import { pushLater, pushTimerDone } from "./push";

// Shared kitchen timers for every wall and the Capacitor companion (Melvin, 2026-11-29: phone remote).
// Arithmetic stays in src/lib/timers.ts; this table is the source of truth when online.

const MAX_TIMERS = 6;
const DONE_KEEP_MS = 5 * 60_000;

type Row = {
  id: string;
  label: string;
  total_ms: number | bigint;
  ends_at: number | bigint | null;
  left_ms: number | bigint;
  created_by: string;
  updated_at: number | bigint;
};

function rowToTimer(r: Row): KitchenTimer & { createdBy: string; updatedAt: number } {
  return {
    id: r.id,
    label: r.label,
    totalMs: Number(r.total_ms),
    endsAt: r.ends_at == null ? null : Number(r.ends_at),
    leftMs: Number(r.left_ms),
    createdBy: r.created_by,
    updatedAt: Number(r.updated_at),
  };
}

export type SharedTimer = ReturnType<typeof rowToTimer>;

export async function listSharedTimers(accountId: string, now = Date.now()): Promise<SharedTimer[]> {
  const rows = await query<Row>(
    "SELECT id, label, total_ms, ends_at, left_ms, created_by, updated_at FROM account_timers WHERE account_id = ? ORDER BY updated_at DESC",
    [accountId],
  );
  const out: SharedTimer[] = [];
  for (const r of rows) {
    const t = rowToTimer(r);
    if (isDone(t, now) && now - (t.endsAt ?? now) > DONE_KEEP_MS) {
      await run("DELETE FROM account_timers WHERE id = ? AND account_id = ?", [t.id, accountId]);
      continue;
    }
    out.push(t);
    if (out.length >= MAX_TIMERS) break;
  }
  return out;
}

async function writeTimer(accountId: string, t: SharedTimer): Promise<void> {
  await run(
    `INSERT INTO account_timers (id, account_id, label, total_ms, ends_at, left_ms, created_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       label = excluded.label,
       total_ms = excluded.total_ms,
       ends_at = excluded.ends_at,
       left_ms = excluded.left_ms,
       updated_at = excluded.updated_at`,
    [t.id, accountId, t.label, t.totalMs, t.endsAt, t.leftMs, t.createdBy, t.updatedAt],
  );
}

export async function startSharedTimer(
  accountId: string,
  input: { label: string; seconds: number; by: string },
  now = Date.now(),
): Promise<SharedTimer | "full"> {
  // Sweep finished timers first so the atomic cap below matches what the wall shows.
  await listSharedTimers(accountId, now);
  const totalMs = Math.max(1, Math.min(24 * 3600, Math.round(input.seconds))) * 1000;
  const t: SharedTimer = {
    id: randomBytes(8).toString("hex"),
    label: input.label.trim().slice(0, 40) || "Timer",
    totalMs,
    endsAt: now + totalMs,
    leftMs: totalMs,
    createdBy: input.by,
    updatedAt: now,
  };
  // Insert only when under the cap so two concurrent starts cannot hide a seventh row.
  const inserted = await run(
    `INSERT INTO account_timers (id, account_id, label, total_ms, ends_at, left_ms, created_by, updated_at)
     SELECT ?, ?, ?, ?, ?, ?, ?, ?
     WHERE (SELECT COUNT(*) FROM account_timers WHERE account_id = ?) < ?`,
    [t.id, accountId, t.label, t.totalMs, t.endsAt, t.leftMs, t.createdBy, t.updatedAt, accountId, MAX_TIMERS],
  );
  if (inserted !== 1) return "full";
  return t;
}

export async function patchSharedTimer(
  accountId: string,
  id: string,
  op: "pause" | "resume" | "add" | "dismiss",
  by: string,
  now = Date.now(),
): Promise<SharedTimer | "missing" | "gone"> {
  const rows = await query<Row>(
    "SELECT id, label, total_ms, ends_at, left_ms, created_by, updated_at FROM account_timers WHERE account_id = ? AND id = ?",
    [accountId, id],
  );
  const row = rows[0];
  if (!row) return "missing";
  let t = rowToTimer(row);
  if (op === "dismiss") {
    await run("DELETE FROM account_timers WHERE id = ? AND account_id = ?", [id, accountId]);
    return "gone";
  }
  if (op === "pause") t = { ...pauseTimer(t, now), createdBy: t.createdBy, updatedAt: now };
  else if (op === "resume") t = { ...resumeTimer(t, now), createdBy: t.createdBy, updatedAt: now };
  else t = { ...addTime(t, 60_000, now), createdBy: t.createdBy, updatedAt: now };
  void by;
  await writeTimer(accountId, t);
  return t;
}

/** Lists the timers and pushes each one that just finished to the household's phones (once per timer, `pushTimerDone`). */
export async function sweepSharedTimers(accountId: string, now = Date.now()): Promise<SharedTimer[]> {
  const list = await listSharedTimers(accountId, now);
  for (const t of list) {
    if (!isDone(t, now) || t.endsAt == null) continue;
    // Notify within the first minute of ringing so a late poll still alerts phones.
    if (now - t.endsAt < 60_000) {
      pushLater(() => pushTimerDone(accountId, t, now));
    }
  }
  return list;
}
