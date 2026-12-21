import handler from "vinext/server/fetch-handler";

import { bindWorkerEnv, type EverydaypaneWorkerEnv } from "../src/server/workersEnv";

interface WaitUntil {
  waitUntil(promise: Promise<unknown>): void;
}

const app = handler as {
  fetch: (request: Request, env: EverydaypaneWorkerEnv, ctx: WaitUntil) => Response | Promise<Response>;
};

interface VisitorCf {
  city?: string;
  country?: string;
  regionCode?: string;
  latitude?: string | number;
  longitude?: string | number;
  timezone?: string;
}

/** Copy Cloudflare's request.cf onto headers so first-visit location and Traffic can read them. */
function withVisitorLocation(request: Request): Request {
  const cf = (request as Request & { cf?: VisitorCf }).cf;
  if (!cf) return request;
  const headers = new Headers(request.headers);
  const set = (name: string, value: string | number | undefined) => {
    if (value !== undefined && value !== "" && !headers.has(name)) headers.set(name, String(value));
  };
  set("cf-ipcity", cf.city);
  set("cf-ipcountry", cf.country);
  set("cf-region-code", cf.regionCode);
  set("cf-iplatitude", cf.latitude);
  set("cf-iplongitude", cf.longitude);
  set("cf-timezone", cf.timezone);
  return new Request(request, { headers });
}

const worker = {
  fetch(request: Request, env: EverydaypaneWorkerEnv, ctx: WaitUntil) {
    bindWorkerEnv(env);
    return app.fetch(withVisitorLocation(request), env, ctx);
  },
  scheduled(_controller: unknown, env: EverydaypaneWorkerEnv, ctx: WaitUntil) {
    bindWorkerEnv(env);
    const secret = env.CRON_SECRET || process.env.CRON_SECRET;
    if (!secret) return;
    const origin = process.env.NEXT_PUBLIC_SITE_URL || "https://www.everydaypane.com";
    const request = new Request(new URL("/api/cron/admin/", origin), {
      headers: { authorization: `Bearer ${secret}` },
    });
    ctx.waitUntil(Promise.resolve(app.fetch(request, env, ctx)));
  },
};

export default worker;
