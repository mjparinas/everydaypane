import { revokeToken } from "@/server/assistantAuth";
import { open, preflight, readForm } from "@/server/oauthHttp";

// RFC 7009. Works even while the feature is switched off, so a connection can always be ended.

export const OPTIONS = preflight;

export async function POST(req: Request) {
  const token = (await readForm(req)).get("token");
  if (token) await revokeToken(token);
  return open({});
}
