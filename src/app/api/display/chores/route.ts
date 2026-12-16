import { choresGet, choresPost } from "@/server/choresApi";
import { loadDisplayConfig } from "@/server/featureFlags";
import { json, sameOrigin, unauthorized } from "@/server/http";
import { accountIdOf, viewerFor } from "@/server/viewer";

// The chore chart for the chores widget: today's chores, who has them, what's done and the week's stars. Displays poll
// it every minute; an unchanged chart answers 304.
export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  return choresGet(req, accountId, (await loadDisplayConfig(accountId)).config);
}

/** A tap on the wall: tick chores, uncheck with PIN when set, or redeem a reward. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  return choresPost(req, accountId, (await loadDisplayConfig(accountId)).config, false);
}
