import { SCOPE_READ, SCOPE_WRITE } from "@/lib/assistants";
import { SITE_URL } from "@/lib/site";
import { sessionForToken } from "@/server/assistantAuth";
import { handleMcp } from "@/server/mcp";
import { CORS, open, preflight, switchedOff } from "@/server/oauthHttp";

// Where Claude, ChatGPT and other assistants connect (src/server/mcp.ts). Signed in with a token from
// /api/oauth/token/ only: never a session cookie or a display token.

export const OPTIONS = preflight;

const allowedOrigin = (origin: string) =>
  origin === new URL(SITE_URL).origin ||
  /^https:\/\/(claude\.ai|claude\.com|chatgpt\.com|chat\.openai\.com)$/.test(origin) ||
  /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

function signInFirst(invalid: boolean): Response {
  const challenge = [
    `resource_metadata="${SITE_URL}/.well-known/oauth-protected-resource/api/mcp"`,
    `scope="${SCOPE_READ} ${SCOPE_WRITE}"`,
    ...(invalid ? [`error="invalid_token"`] : []),
  ].join(", ");
  return Response.json(
    { error: "Sign in first" },
    { status: 401, headers: { ...CORS, "Cache-Control": "no-store", "WWW-Authenticate": `Bearer ${challenge}` } },
  );
}

export async function POST(req: Request) {
  const off = await switchedOff();
  if (off) return off;
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigin(origin)) return open({ error: "Not allowed" }, 403);
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  const who = token ? await sessionForToken(token) : null;
  if (!who) return signInFirst(Boolean(token));
  const raw = await req.text();
  if (raw.length > 100_000) return open({ error: "Too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return open({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  const reply = await handleMcp(body, req.headers, who);
  return reply.body === undefined ? new Response(null, { status: reply.status, headers: CORS }) : open(reply.body, reply.status);
}

// No server-to-client stream and no sessions to end.
const notAllowed = () => new Response(null, { status: 405, headers: { ...CORS, Allow: "POST, OPTIONS" } });
export const GET = notAllowed;
export const DELETE = notAllowed;
