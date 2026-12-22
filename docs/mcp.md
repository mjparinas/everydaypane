# AI assistants (MCP)

Household members connect Claude, ChatGPT or another Model Context Protocol client to their own household. Nothing to
configure: no Worker secret and no Clerk setting. Staff can switch it off for everyone with `feature.assistants` in
`/admin/` › Flags, which makes the endpoint and the OAuth routes answer 404.

## Connect

- Address: `https://www.everydaypane.com/api/mcp/` (keep the trailing slash and `www`).
- Claude: claude.ai › Customize › Connectors › Add › Add custom connector. Team and Enterprise owners add it for the
  organization first.
- Claude Code: `claude mcp add --transport http everydaypane https://www.everydaypane.com/api/mcp/`, then `/mcp`.
- ChatGPT: Plugins › + › Add custom MCP server, OAuth. OpenAI has moved this menu before.

The assistant opens `/oauth/authorize/`, the person signs in and chooses **Allow**. Unticking **Let It Add Things** gives
read access only.

## Tools

| Tool | Does |
| --- | --- |
| `get_week` | Events, meals and weather by day, open shopping, to-do lists, family names |
| `add_events` | Family calendar events (never Google, Microsoft or linked calendars); skips duplicates; none once the calendar is full, 100 a day |
| `plan_meals` | Meals from today to 56 days ahead; won't replace one without `replace` |
| `add_shopping` | Shopping items; skips ones already open |
| `add_todos` | To-dos on a connected Google Tasks, Microsoft To Do or Todoist list |
| `tick_off` | Ticks or unticks shopping and to-dos |
| `post_note` | A message board note signed by the connected person; pops up and notifies like any note |

No tool deletes. Nothing reads presence, cameras, smart devices, photos, message board notes, settings or secrets.

## Security

- Bearer token only; cookies and display tokens are refused. Browser requests from unlisted origins are refused.
- Tokens and codes are stored as hashes. Access 1 hour, refresh 90 days and rotating; reusing an old refresh token
  revokes the connection.
- A connection ends when the person leaves the household, on **Disconnect**, or on `/api/oauth/revoke/`.
- Ten connections a person; 600 calls an hour per connection, 200 writes an hour per person.

## After a deploy

```bash
curl https://www.everydaypane.com/.well-known/oauth-authorization-server
curl https://www.everydaypane.com/.well-known/oauth-protected-resource/api/mcp
curl -i -X POST https://www.everydaypane.com/api/mcp/   # 401 with WWW-Authenticate
```

Cloudflare's WAF or bot rules must not challenge these paths: assistants call them from data centres, not browsers.

## Screenshots

`NEXT_PUBLIC_SITE_URL=https://www.everydaypane.com npm run build && node scripts/assistant-screenshots.mjs`, then
`ONLY=assistants node scripts/email-images.mjs`. If a picture's size changes, update its `w` and `h` in
`src/content/assistantPosts.ts` (a test checks).
