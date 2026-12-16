import { connectFitbit, FITBIT_STATE_COOKIE, fitbitRedirect } from "@/server/fitbit";
import { finishOAuthCallback } from "@/server/oauthCallback";

export function GET(req: Request) {
  return finishOAuthCallback(req, {
    query: "fitbit",
    hash: "#settings/content",
    stateCookie: FITBIT_STATE_COOKIE,
    connect: (accountId, code, origin) => connectFitbit(accountId, code, fitbitRedirect(origin)),
  });
}
