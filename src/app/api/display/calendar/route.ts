import { combinedFeed } from "@/server/calendars";
import { ConfigCorruptError } from "@/server/config";
import { loadDisplayConfig } from "@/server/featureFlags";
import { configCorrupt, json, unauthorized } from "@/server/http";
import { accountIdOf, viewerFor } from "@/server/viewer";

export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  try {
    const { config } = await loadDisplayConfig(accountId);
    const feed = await combinedFeed(accountId, config);
    if (!feed.connected) return json({ ...feed.data, updatedAt: Date.now(), connected: false });
    return json({ ...feed.data, connected: true, stale: feed.stale });
  } catch (e) {
    if (e instanceof ConfigCorruptError) return configCorrupt();
    return json({ error: "The calendar is unavailable right now" }, 502);
  }
}
