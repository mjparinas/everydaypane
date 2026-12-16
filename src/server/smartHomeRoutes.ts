import "server-only";

import type { NativeSmartProvider } from "@/lib/smartHome";

import { json, unauthorized } from "./http";
import { finishOAuthCallback } from "./oauthCallback";
import {
  clearedSmartStateCookie,
  connectSmartHome,
  newSmartState,
  SMART_STATE_COOKIE,
  smartConfigured,
  smartConsentUrl,
  smartRedirectUri,
  smartStateCookie,
} from "./smartHomeAuth";
import { adminFor } from "./viewer";

const ENV_NAMES: Record<NativeSmartProvider, string> = {
  nest: "NEST_PROJECT_ID and Google OAuth client (or NEST_CLIENT_ID / NEST_CLIENT_SECRET)",
  ecobee: "ECOBEE_CLIENT_ID and ECOBEE_CLIENT_SECRET",
  smartthings: "SMARTTHINGS_CLIENT_ID and SMARTTHINGS_CLIENT_SECRET",
  hue: "HUE_CLIENT_ID and HUE_CLIENT_SECRET",
};

export async function startSmartHomeConnect(provider: NativeSmartProvider, req: Request): Promise<Response> {
  const session = await adminFor(req);
  if (!session) return unauthorized();
  if (!smartConfigured(provider)) return json({ error: `${ENV_NAMES[provider]} aren't set` }, 503);
  const state = newSmartState();
  return new Response(null, {
    status: 303,
    headers: {
      Location: smartConsentUrl(provider, state, smartRedirectUri(provider, new URL(req.url).origin)),
      "Set-Cookie": smartStateCookie(state),
      "Cache-Control": "no-store",
    },
  });
}

export function finishSmartHomeConnect(provider: NativeSmartProvider, req: Request): Promise<Response> {
  return finishOAuthCallback(req, {
    query: provider,
    hash: "#settings/smart-home",
    stateCookie: SMART_STATE_COOKIE,
    clearCookie: clearedSmartStateCookie(),
    logName: provider,
    connect: (accountId, code, origin) => connectSmartHome(accountId, provider, code, smartRedirectUri(provider, origin)),
  });
}
