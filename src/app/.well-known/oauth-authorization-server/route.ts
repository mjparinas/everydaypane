import { SCOPE_READ, SCOPE_WRITE } from "@/lib/assistants";
import { SITE_URL } from "@/lib/site";
import { open, preflight, switchedOff } from "@/server/oauthHttp";

// RFC 8414: where assistants sign in. The issuer is the site itself.

export const OPTIONS = preflight;

export async function GET() {
  const off = await switchedOff();
  if (off) return off;
  return open({
    issuer: SITE_URL,
    authorization_endpoint: `${SITE_URL}/oauth/authorize/`,
    token_endpoint: `${SITE_URL}/api/oauth/token/`,
    registration_endpoint: `${SITE_URL}/api/oauth/register/`,
    revocation_endpoint: `${SITE_URL}/api/oauth/revoke/`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [SCOPE_READ, SCOPE_WRITE],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
  });
}
