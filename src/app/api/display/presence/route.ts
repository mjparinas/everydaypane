import type { PresenceFeed } from "@/lib/display/types";
import { loadConfig } from "@/server/config";
import { json, unauthorized } from "@/server/http";
import { homeAwayPeople } from "@/server/mobile";
import { ensureHomePlace, listPresenceMembers } from "@/server/mobilePresence";
import { accountIdOf, viewerFor } from "@/server/viewer";

// People on the wall's Who's Home from the Everydaypane app (Melvin, 2026-11-29 GPS places; 2026-12-04 the home
// geofence with arrival and leaving times). Coordinates and emails stay off the wire. Someone sharing both ways shows
// once: the GPS place says where, and the geofence's time joins it when the two agree on home or away.

export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  const { config } = await loadConfig(accountId);
  await ensureHomePlace(accountId, config.location);
  const [gps, geofence] = await Promise.all([listPresenceMembers(accountId), homeAwayPeople(accountId)]);
  const fenceBy = new Map(geofence.map((p) => [p.memberKey, p]));
  const members: PresenceFeed["members"] = gps.map((m) => {
    const fence = fenceBy.get(m.memberKey);
    fenceBy.delete(m.memberKey);
    return { name: m.displayName, home: m.home, where: m.placeLabel, since: fence && fence.home === m.home ? fence.since : null };
  });
  for (const p of fenceBy.values()) members.push({ name: p.name, home: p.home, where: p.home ? "Home" : "Away", since: p.since });
  members.sort((a, b) => a.name.localeCompare(b.name));
  const feed: PresenceFeed = { updatedAt: Date.now(), members };
  return json(feed);
}
