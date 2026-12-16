import { json, sameOrigin, unauthorized } from "@/server/http";
import { timersGet, timersPost } from "@/server/timersApi";
import { accountIdOf, viewerFor } from "@/server/viewer";

// Shared kitchen timers on the wall (Melvin, 2026-11-29). Local widget storage remains a fallback when offline.

export async function GET(req: Request) {
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  return timersGet(accountIdOf(viewer));
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
  const viewer = await viewerFor(req);
  if (!viewer) return unauthorized();
  const by = viewer.kind === "device" ? `display:${viewer.device.id}` : viewer.session.email; // person = admin preview
  return timersPost(req, accountIdOf(viewer), by);
}
