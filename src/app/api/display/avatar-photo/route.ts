import { avatarPhoto } from "@/server/avatarPhotos";
import { loadDisplayConfig } from "@/server/featureFlags";
import { notFound, unauthorized } from "@/server/http";
import { accountIdOf, viewerFor } from "@/server/viewer";

// A face photo for a calendar or chore person. Walls get only photos the saved settings name.
export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const accountId = accountIdOf(viewer);
  const id = new URL(req.url).searchParams.get("i") ?? "";
  try {
    const { config } = await loadDisplayConfig(accountId);
    return (await avatarPhoto(accountId, config, id, viewer.kind !== "device")) ?? notFound();
  } catch {
    return new Response(null, { status: 502 });
  }
}
