import { z } from "zod";

import { householdKeyRoutes } from "@/server/householdKeyRoutes";
import { savedQuota, saveTrackKey, trackQuota, TrackRefused } from "@/server/packages";

// Settings › Packages: whether a 17TRACK API key is saved and how much of its tracking quota is left. The key goes in
// only; nothing here ever sends it back.

const routes = householdKeyRoutes({
  name: "17TRACK",
  read: savedQuota,
  fields: (quota) => quota ?? {},
  body: z.object({ apiKey: z.string().trim().min(16).max(100) }),
  badBody: "Paste the API key from 17TRACK's API dashboard.",
  check: (b) => trackQuota(b.apiKey),
  save: (accountId, b) => saveTrackKey(accountId, b?.apiKey ?? null),
  refused: TrackRefused,
  savedRefused: "17TRACK refused the saved API key. Paste it again.",
  newRefused: "17TRACK didn't accept that API key.",
});

export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
