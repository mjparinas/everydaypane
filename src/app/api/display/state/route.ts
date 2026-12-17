import { lockForFree } from "@/lib/config/freeWall";
import { ConfigCorruptError } from "@/server/config";
import { displayPayload } from "@/server/display";
import { DISPLAY_ASSET_VERSION } from "@/server/displayHtml";
import { loadDisplayConfig } from "@/server/featureFlags";
import { configCorrupt, json, unauthorized } from "@/server/http";
import { planForAccount } from "@/server/planGates";
import { accountIdOf, viewerFor } from "@/server/viewer";

// Displays poll this every 30 seconds (and Household walls also long-poll config-watch). The ETag includes the
// settings version, the device's view and instant-refresh eligibility, which can change without a settings save.
export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  const preview = viewer.kind === "person" && viewer.session.role === "admin" ? new URL(req.url).searchParams.get("view") : null;
  if (viewer.kind === "person" && !preview) return unauthorized();
  let config;
  let version: number;
  let plan: Awaited<ReturnType<typeof planForAccount>>;
  try {
    [{ config, version }, plan] = await Promise.all([
      loadDisplayConfig(accountId, { fresh: true, lockFree: false }),
      planForAccount(accountId),
    ]);
  } catch (e) {
    if (e instanceof ConfigCorruptError) return configCorrupt();
    throw e;
  }
  const device = viewer.kind === "device" ? viewer.device : null;
  const etag = `"${version}-${device?.viewId ?? preview ?? "auto"}-${plan}"`;
  if (req.headers.get("if-none-match") === etag)
    return new Response(null, {
      status: 304,
      headers: { ETag: etag, "Cache-Control": "no-cache", "X-Display-Release": DISPLAY_ASSET_VERSION },
    });
  // A Free household's wall shows only what Free includes; Household widgets stay as "paused" notes (trial ended).
  // The household preview keeps every view, so a Free admin can still open and tidy the ones the wall dropped.
  const shown = plan === "paid" || preview ? config : lockForFree(config);
  return json(displayPayload(shown, version, device, preview, { instantRefresh: plan === "paid", brandMark: plan === "free", plan }), 200, {
    ETag: etag,
    "Cache-Control": "no-cache",
    "X-Display-Release": DISPLAY_ASSET_VERSION,
  });
}
