import { loadConfig } from "@/server/config";
import { json, unauthorized } from "@/server/http";
import { ensureHomePlace, listPresenceMembers } from "@/server/mobilePresence";
import { accountIdOf, viewerFor } from "@/server/viewer";

// Mobile presence members for the wall Who's home widget (Melvin, 2026-11-29). Coordinates stay off the wire.

export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  const { config } = await loadConfig(accountId);
  await ensureHomePlace(accountId, config.location);
  const members = await listPresenceMembers(accountId);
  return json({
    updatedAt: Date.now(),
    members: members.map((m) => ({
      name: m.displayName,
      home: m.home,
      where: m.placeLabel,
      updatedAt: m.updatedAt,
    })),
  });
}
