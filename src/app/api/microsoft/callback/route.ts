import { seedCalendars } from "@/server/calendarSeed";
import { clearedStateCookie, connect, listCalendars, redirectUri, STATE_COOKIE } from "@/server/microsoft";
import { finishOAuthCallback } from "@/server/oauthCallback";

export function GET(req: Request) {
  return finishOAuthCallback(req, {
    query: "microsoft",
    hash: "#settings",
    stateCookie: STATE_COOKIE,
    clearCookie: clearedStateCookie(),
    logName: "Microsoft",
    connect: (accountId, code, origin) => connect(accountId, code, redirectUri(origin)),
    afterConnect: (accountId) => seedCalendars(accountId, "microsoft", listCalendars, "Microsoft"),
  });
}
