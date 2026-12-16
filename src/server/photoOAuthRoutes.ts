import "server-only";

import { json, unauthorized } from "./http";
import { finishOAuthCallback } from "./oauthCallback";
import {
  clearedPhotoOAuthStateCookie,
  connectPhotoOAuth,
  newPhotoOAuthState,
  PHOTO_OAUTH_STATE,
  photoOAuthConfigured,
  photoOAuthConsentUrl,
  photoOAuthRedirect,
  photoOAuthStateCookie,
  type PhotoOAuthService,
} from "./photoAuth";
import { adminFor } from "./viewer";

const ENV: Record<PhotoOAuthService, string> = {
  dropbox: "DROPBOX_CLIENT_ID and DROPBOX_CLIENT_SECRET",
  box: "BOX_CLIENT_ID and BOX_CLIENT_SECRET",
  flickr: "FLICKR_API_KEY and FLICKR_API_SECRET",
  smugmug: "SMUGMUG_API_KEY and SMUGMUG_API_SECRET",
};

export async function startPhotoOAuth(service: PhotoOAuthService, req: Request): Promise<Response> {
  const session = await adminFor(req);
  if (!session) return unauthorized();
  if (!photoOAuthConfigured(service)) return json({ error: `${ENV[service]} aren't set` }, 503);
  const state = newPhotoOAuthState();
  return new Response(null, {
    status: 303,
    headers: {
      Location: photoOAuthConsentUrl(service, state, photoOAuthRedirect(service, new URL(req.url).origin)),
      "Set-Cookie": photoOAuthStateCookie(state),
      "Cache-Control": "no-store",
    },
  });
}

export function finishPhotoOAuth(service: PhotoOAuthService, req: Request): Promise<Response> {
  return finishOAuthCallback(req, {
    query: service,
    hash: "#settings/photos",
    stateCookie: PHOTO_OAUTH_STATE,
    clearCookie: clearedPhotoOAuthStateCookie(),
    logName: service,
    connect: (accountId, code, origin) => connectPhotoOAuth(accountId, service, code, photoOAuthRedirect(service, origin)),
  });
}
