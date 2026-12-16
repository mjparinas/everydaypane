import "server-only";

import { loadConfig, saveConfig } from "./config";

// On a first connection of a calendar account (Google, Microsoft 365), the account's calendars are written into the
// settings with only its own (primary) calendar switched on, so displays show it straight away.

interface AccountCalendar {
  id: string;
  name: string;
  color: string;
  primary: boolean;
}

/** "stale" when a concurrent Publish kept the save from landing; otherwise nothing (seeded, or nothing to do). Errors
 * listing the calendars are logged and swallowed: the account is connected all the same, and the calendars can be
 * picked in the household panel. */
export async function seedCalendars(
  accountId: string,
  provider: "google" | "microsoft",
  list: (accountId: string) => Promise<AccountCalendar[]>,
  label: string,
): Promise<"stale" | undefined> {
  try {
    let stored = await loadConfig(accountId);
    if (stored.config.integrations[provider].calendars.length) return undefined;
    const calendars = (await list(accountId)).slice(0, 50).map((c) => ({ id: c.id, name: c.name, color: c.color, enabled: c.primary }));
    const config = structuredClone(stored.config);
    config.integrations[provider].calendars = calendars;
    let saved = await saveConfig(accountId, config, stored.version);
    if (!saved.ok && saved.status === 409) {
      // Concurrent Publish: retry once against the latest version.
      stored = await loadConfig(accountId);
      if (stored.config.integrations[provider].calendars.length === 0) {
        const retry = structuredClone(stored.config);
        retry.integrations[provider].calendars = calendars;
        saved = await saveConfig(accountId, retry, stored.version);
      } else {
        saved = { ok: true, version: stored.version };
      }
    }
    if (!saved.ok) return "stale";
  } catch (error) {
    console.error(`Couldn't list ${label} calendars`, error);
  }
  return undefined;
}
