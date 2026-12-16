import "server-only";

import type { z } from "zod";

import { json, readJson, sameOrigin, unauthorized } from "./http";
import { adminFor } from "./viewer";

// GET, PUT and DELETE for a service a household connects by pasting its own key or sign-in in Settings (17TRACK,
// Rachio, Airthings, Blue Riiot). The key goes in only, after the service accepts it; nothing here ever sends it back.
// GET says whether one is saved, with what the service lists for the widget's picker.

export interface HouseholdKeyService<Body, Data> {
  /** The service's name in messages ("Rachio"). */
  name: string;
  /** What the saved key sees, or null when none is saved. */
  read: (accountId: string) => Promise<Data | null>;
  /** The fields GET, PUT and DELETE answer with besides `configured` and `error`, from what was read (null: nothing). */
  fields: (data: Data | null) => object;
  body: z.ZodType<Body>;
  /** Said when the body doesn't parse. */
  badBody: string;
  /** Checks a new key with the service, answering what it sees; throws `refused` when the service turns it down. */
  check: (body: Body) => Promise<Data>;
  save: (accountId: string, body: Body | null) => Promise<void>;
  refused: abstract new (...args: never[]) => Error;
  /** Said when the service turns down the saved key, and a new one. */
  savedRefused: string;
  newRefused: string;
}

export function householdKeyRoutes<Body, Data>(s: HouseholdKeyService<Body, Data>) {
  return {
    async GET(req: Request): Promise<Response> {
      const session = await adminFor(req);
      if (!session) return unauthorized();
      try {
        const data = await s.read(session.accountId);
        return json({ configured: data !== null, ...s.fields(data), error: "" });
      } catch (e) {
        const error = e instanceof s.refused ? s.savedRefused : `Couldn't reach ${s.name}. Try again in a minute.`;
        return json({ configured: true, ...s.fields(null), error });
      }
    },

    async PUT(req: Request): Promise<Response> {
      if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
      const session = await adminFor(req);
      if (!session) return unauthorized();
      const parsed = s.body.safeParse(await readJson(req, 1000).catch(() => null));
      if (!parsed.success) return json({ error: s.badBody }, 400);
      let data: Data;
      try {
        data = await s.check(parsed.data);
      } catch (e) {
        if (e instanceof s.refused) return json({ error: s.newRefused }, 400);
        return json({ error: `Couldn't reach ${s.name} to check it. Try again in a minute.` }, 502);
      }
      await s.save(session.accountId, parsed.data);
      return json({ configured: true, ...s.fields(data), error: "" });
    },

    async DELETE(req: Request): Promise<Response> {
      if (!sameOrigin(req)) return json({ error: "Not allowed" }, 403);
      const session = await adminFor(req);
      if (!session) return unauthorized();
      await s.save(session.accountId, null);
      return json({ configured: false, ...s.fields(null), error: "" });
    },
  };
}
