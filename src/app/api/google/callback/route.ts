import { seedCalendars } from "@/server/calendarSeed";
import { clearedStateCookie, connect, listCalendars, redirectUri, STATE_COOKIE } from "@/server/google";
import { finishOAuthCallback } from "@/server/oauthCallback";

// Google sends the admin back here after the consent screen. The code is traded for a refresh token (stored
// encrypted), and on a first connection the account's own calendar is switched on so displays show it straight away.
export function GET(req: Request) {
  return finishOAuthCallback(req, {
    query: "google",
    hash: "#settings",
    stateCookie: STATE_COOKIE,
    clearCookie: clearedStateCookie(),
    logName: "Google",
    connect: (accountId, code, origin) => connect(accountId, code, redirectUri(origin)),
    afterConnect: (accountId) => seedCalendars(accountId, "google", listCalendars, "Google"),
  });
}
