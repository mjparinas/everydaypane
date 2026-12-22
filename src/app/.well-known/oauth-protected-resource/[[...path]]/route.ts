import { mcpUrl, SCOPE_READ, SCOPE_WRITE } from "@/lib/assistants";
import { SITE_URL } from "@/lib/site";
import { open, preflight, switchedOff } from "@/server/oauthHttp";

// RFC 9728: tells an assistant which authorization server guards /api/mcp/.

export const OPTIONS = preflight;

export async function GET() {
  const off = await switchedOff();
  if (off) return off;
  return open({
    resource: mcpUrl(SITE_URL),
    resource_name: "Everydaypane",
    authorization_servers: [SITE_URL],
    scopes_supported: [SCOPE_READ, SCOPE_WRITE],
    bearer_methods_supported: ["header"],
  });
}
