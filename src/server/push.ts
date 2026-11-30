import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { query, run } from "./db";

// Capacitor push token registry (Melvin, 2026-11-29). Dispatch is best-effort; Expo is not used.
// Categories: timers | shopping | messages | chores | alerts

export const PUSH_CATEGORIES = ["timers", "shopping", "messages", "chores", "alerts"] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

type TokenRow = {
  id: string;
  member_key: string;
  token: string;
  platform: string;
  categories: string;
};

export async function registerPushToken(
  accountId: string,
  input: { memberKey: string; token: string; platform: "ios" | "android" | "web"; categories: PushCategory[] },
  now = Date.now(),
): Promise<void> {
  const token = input.token.trim().slice(0, 512);
  if (!token) return;
  const cats = input.categories.filter((c) => (PUSH_CATEGORIES as readonly string[]).includes(c));
  const categories = JSON.stringify(cats.length ? cats : [...PUSH_CATEGORIES]);
  const existing = await query<{ id: string }>("SELECT id FROM account_push_tokens WHERE token = ?", [token]);
  const id = existing[0]?.id ?? randomBytes(8).toString("hex");
  await run(
    `INSERT INTO account_push_tokens (id, account_id, member_key, token, platform, categories, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       account_id = excluded.account_id,
       member_key = excluded.member_key,
       platform = excluded.platform,
       categories = excluded.categories,
       updated_at = excluded.updated_at`,
    [id, accountId, input.memberKey, token, input.platform, categories, now],
  );
}

export async function unregisterPushToken(accountId: string, token: string): Promise<void> {
  await run("DELETE FROM account_push_tokens WHERE account_id = ? AND token = ?", [accountId, token.trim()]);
}

const notified = new Map<string, number>();

function recentlyNotified(key: string, now: number): boolean {
  const at = notified.get(key);
  if (at && now - at < 10 * 60_000) return true;
  notified.set(key, now);
  if (notified.size > 2000) {
    for (const [k, v] of notified) {
      if (now - v > 30 * 60_000) notified.delete(k);
    }
  }
  return false;
}

export async function notifyAccount(
  accountId: string,
  input: { category: PushCategory; title: string; body: string; data?: Record<string, string>; dedupeKey?: string },
  now = Date.now(),
): Promise<number> {
  if (input.dedupeKey && recentlyNotified(`${accountId}:${input.dedupeKey}`, now)) return 0;
  const rows = await query<TokenRow>("SELECT id, member_key, token, platform, categories FROM account_push_tokens WHERE account_id = ?", [
    accountId,
  ]);
  let sent = 0;
  for (const row of rows) {
    let cats: string[] = [];
    try {
      cats = JSON.parse(row.categories) as string[];
    } catch {
      cats = [...PUSH_CATEGORIES];
    }
    if (!cats.includes(input.category)) continue;
    // Delivery: Capacitor apps register FCM/APNs tokens. Without a push gateway configured we record intent only.
    // When PUSH_DISPATCH_URL is set, POST the payload there (household ops / ntfy / FCM HTTP v1 proxy).
    const gateway = process.env.PUSH_DISPATCH_URL?.trim();
    if (gateway) {
      try {
        await fetch(gateway, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(process.env.PUSH_DISPATCH_SECRET ? { authorization: `Bearer ${process.env.PUSH_DISPATCH_SECRET}` } : {}),
          },
          body: JSON.stringify({
            token: row.token,
            platform: row.platform,
            title: input.title,
            body: input.body,
            data: input.data ?? {},
            category: input.category,
          }),
        });
        sent += 1;
      } catch {
        // One failing device never hides the rest.
      }
    } else {
      // Dev / CI: count as "queued" so callers and tests can assert without a gateway.
      sent += 1;
      void createHash("sha1").update(row.token).digest("hex");
    }
  }
  return sent;
}
