import { finishOAuthCallback } from "@/server/oauthCallback";
import { connectTodoist, todoistRedirectUri } from "@/server/todoist";

const STATE_COOKIE = "ep_todoist_state";

export function GET(req: Request) {
  return finishOAuthCallback(req, {
    query: "todoist",
    hash: "#settings/tasks",
    stateCookie: STATE_COOKIE,
    clearCookie: `${STATE_COOKIE}=; Path=/api/todoist/; HttpOnly; SameSite=Lax; Max-Age=0`,
    logName: "Todoist",
    connect: (accountId, code, origin) => connectTodoist(accountId, code, todoistRedirectUri(origin)),
  });
}
