import { z } from "zod";

import { blueRiiotPools, BlueRiiotRefused, checkBlueRiiotLogin, saveBlueRiiotLogin } from "@/server/blueRiiot";
import { householdKeyRoutes } from "@/server/householdKeyRoutes";

// Settings › Pool: whether a Blue Riiot sign-in is saved, and its pools for the widget's picker. The email and password
// go in only; nothing here ever sends them back.

const routes = householdKeyRoutes({
  name: "Blue Riiot",
  read: async (accountId) => (await blueRiiotPools(accountId))?.map(({ id, name }) => ({ id, name })) ?? null,
  fields: (pools) => ({ pools: pools ?? [] }),
  body: z.object({ email: z.email().max(200), password: z.string().min(1).max(200) }),
  badBody: "Enter the email and password you use in the Blue Riiot app.",
  check: (b) => checkBlueRiiotLogin(b.email.trim(), b.password),
  save: (accountId, b) => saveBlueRiiotLogin(accountId, b && { email: b.email.trim(), password: b.password }),
  refused: BlueRiiotRefused,
  savedRefused: "Blue Riiot refused the saved sign-in. Enter it again.",
  newRefused: "Blue Riiot didn't accept that email and password.",
});

export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
