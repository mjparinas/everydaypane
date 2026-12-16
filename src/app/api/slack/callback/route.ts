import { finishOAuthCallback } from "@/server/oauthCallback";
import { connectSlack, SLACK_STATE_COOKIE, slackRedirect } from "@/server/slack";

export function GET(req: Request) {
  return finishOAuthCallback(req, {
    query: "slack",
    hash: "#settings/content",
    stateCookie: SLACK_STATE_COOKIE,
    connect: (accountId, code, origin) => connectSlack(accountId, code, slackRedirect(origin)),
  });
}
