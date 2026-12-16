import "server-only";

import type { MusicService } from "@/lib/display/types";

import { json, unauthorized } from "./http";
import {
  clearedMusicStateCookie,
  connectMusic,
  MUSIC_STATE_COOKIE,
  musicConfigured,
  musicConsentUrl,
  musicRedirectUri,
  musicStateCookie,
  newMusicState,
} from "./musicAuth";
import { finishOAuthCallback } from "./oauthCallback";
import { adminFor } from "./viewer";

// The sign-in round trip for Spotify and Sonos, shared by /api/music/<service>/connect/ and /callback/. The one-time
// state value in a cookie makes sure the code coming back belongs to the admin who started, so nobody can trick an
// admin's browser into connecting someone else's account.

const ENV_NAMES: Record<MusicService, string> = {
  spotify: "SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET",
  sonos: "SONOS_CLIENT_ID and SONOS_CLIENT_SECRET",
};

export async function startMusicConnect(service: MusicService, req: Request): Promise<Response> {
  const session = await adminFor(req);
  if (!session) return unauthorized();
  if (!musicConfigured(service)) return json({ error: `${ENV_NAMES[service]} aren't set` }, 503);
  const state = newMusicState();
  return new Response(null, {
    status: 303,
    headers: {
      Location: musicConsentUrl(service, state, musicRedirectUri(service, new URL(req.url).origin)),
      "Set-Cookie": musicStateCookie(state),
      "Cache-Control": "no-store",
    },
  });
}

export function finishMusicConnect(service: MusicService, req: Request): Promise<Response> {
  return finishOAuthCallback(req, {
    query: service,
    hash: "#settings",
    stateCookie: MUSIC_STATE_COOKIE,
    clearCookie: clearedMusicStateCookie(),
    logName: service,
    connect: (accountId, code, origin) => connectMusic(accountId, service, code, musicRedirectUri(service, origin)),
  });
}
