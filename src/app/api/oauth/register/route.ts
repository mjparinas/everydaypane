import { registerClient } from "@/server/assistantAuth";
import { rateLimit } from "@/server/db";
import { clientIp, readJson } from "@/server/http";
import { open, preflight, switchedOff } from "@/server/oauthHttp";

// Dynamic Client Registration (RFC 7591), for apps that don't publish a client metadata document.

export const OPTIONS = preflight;

export async function POST(req: Request) {
  const off = await switchedOff();
  if (off) return off;
  if (!(await rateLimit(`oauth-register:${clientIp(req)}`, 60, 60 * 60_000))) return open({ error: "temporarily_unavailable" }, 429);
  const body = (await readJson(req, 8_000).catch(() => null)) as { client_name?: unknown; redirect_uris?: unknown } | null;
  const client = body ? await registerClient(body) : null;
  if (!client) return open({ error: "invalid_redirect_uri" }, 400);
  return open(
    {
      client_id: client.id,
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    201,
  );
}
