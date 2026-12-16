import { finishOAuthCallback } from "@/server/oauthCallback";
import { connectOura, OURA_STATE_COOKIE, ouraRedirect } from "@/server/oura";

export function GET(req: Request) {
  return finishOAuthCallback(req, {
    query: "oura",
    hash: "#settings/oura",
    stateCookie: OURA_STATE_COOKIE,
    clearCookie: `${OURA_STATE_COOKIE}=; Path=/api/oura/; HttpOnly; SameSite=Lax; Max-Age=0`,
    connect: (accountId, code, origin) => connectOura(accountId, code, ouraRedirect(origin)),
  });
}
