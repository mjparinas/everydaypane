import { exchangeCode, refreshTokens, type TokenResult } from "@/server/assistantAuth";
import { rateLimit } from "@/server/db";
import { clientIp } from "@/server/http";
import { open, preflight, readForm, switchedOff } from "@/server/oauthHttp";

export const OPTIONS = preflight;

export async function POST(req: Request) {
  const off = await switchedOff();
  if (off) return off;
  // Generous: an assistant's servers ask on behalf of many households from the same addresses.
  if (!(await rateLimit(`oauth-token:${clientIp(req)}`, 1200, 60 * 60_000))) return open({ error: "temporarily_unavailable" }, 429);
  const form = await readForm(req);
  const grant = form.get("grant_type");
  let result: TokenResult;
  if (grant === "authorization_code") {
    result = await exchangeCode({
      code: form.get("code") ?? "",
      clientId: form.get("client_id") ?? "",
      redirectUri: form.get("redirect_uri") ?? "",
      verifier: form.get("code_verifier") ?? "",
    });
  } else if (grant === "refresh_token") {
    result = await refreshTokens({ refreshToken: form.get("refresh_token") ?? "", clientId: form.get("client_id") ?? "" });
  } else {
    return open({ error: "unsupported_grant_type" }, 400);
  }
  return result.ok ? open(result.tokens) : open({ error: result.error }, 400);
}
