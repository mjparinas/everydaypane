import { z } from "zod";

import { householdKeyRoutes } from "@/server/householdKeyRoutes";
import { checkRachioKey, rachioControllers, RachioRefused, saveRachioKey } from "@/server/rachio";

// Settings › Sprinklers: whether a Rachio API key is saved, and its controllers for the widget's picker. The key goes
// in only; nothing here ever sends it back.

const routes = householdKeyRoutes({
  name: "Rachio",
  read: (accountId) => rachioControllers(accountId),
  fields: (controllers) => ({ controllers: controllers ?? [] }),
  body: z.object({ apiKey: z.string().trim().min(16).max(100) }),
  badBody: "Paste the API key from the Rachio app.",
  check: (b) => checkRachioKey(b.apiKey),
  save: (accountId, b) => saveRachioKey(accountId, b?.apiKey ?? null),
  refused: RachioRefused,
  savedRefused: "Rachio refused the saved API key. Paste it again.",
  newRefused: "Rachio didn't accept that API key.",
});

export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
