import { ConfigCorruptError } from "@/server/config";
import { loadDisplayConfig } from "@/server/featureFlags";
import { configCorrupt, json, unauthorized } from "@/server/http";
import { accountIdOf, viewerFor } from "@/server/viewer";
import { weather } from "@/server/weather";

export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  try {
    const data = await weather((await loadDisplayConfig(accountId)).config);
    return json({ ...data.value, stale: data.stale });
  } catch (e) {
    if (e instanceof ConfigCorruptError) return configCorrupt();
    return json({ error: "Weather is unavailable right now" }, 502);
  }
}
