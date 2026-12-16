import { z } from "zod";

import { airthingsDevices, AirthingsRefused, checkAirthingsClient, saveAirthingsClient } from "@/server/airthings";
import { householdKeyRoutes } from "@/server/householdKeyRoutes";

// Settings › Indoor air: whether an Airthings API client is saved, and its devices for the widget's picker. The id and
// secret go in only; nothing here ever sends them back.

const routes = householdKeyRoutes({
  name: "Airthings",
  read: (accountId) => airthingsDevices(accountId),
  fields: (devices) => ({ devices: devices ?? [] }),
  body: z.object({ clientId: z.string().trim().min(8).max(100), clientSecret: z.string().trim().min(8).max(200) }),
  badBody: "Paste both the client id and the secret.",
  check: (b) => checkAirthingsClient(b.clientId, b.clientSecret),
  save: (accountId, b) => saveAirthingsClient(accountId, b && { id: b.clientId, secret: b.clientSecret }),
  refused: AirthingsRefused,
  savedRefused: "Airthings refused the saved API client. Paste it again.",
  newRefused: "Airthings didn't accept that client id and secret.",
});

export const GET = routes.GET;
export const PUT = routes.PUT;
export const DELETE = routes.DELETE;
