// AI assistants connected over MCP (Melvin, 2026-12-21: "add the MCP to the consumer side as you've recommended").
// Shared by the server, the consent page and the settings card, so kept free of server imports.

/** Where an assistant connects. The trailing slash is the site's own rule (next.config.ts). */
export const MCP_PATH = "/api/mcp/";

export const SCOPE_READ = "family:read";
export const SCOPE_WRITE = "family:write";

export const mcpUrl = (siteUrl: string) => `${siteUrl}${MCP_PATH}`;

/** What an assistant can do, in the words the consent page and settings use. */
export const ASSISTANT_CAN_READ = "See the calendar, meals, shopping list, to-dos and weather";
export const ASSISTANT_CAN_WRITE = "Add events, meals, shopping, to-dos and notes, and tick things off";
export const ASSISTANT_NEVER = "Never sees who's home, cameras, smart devices, photos, settings or passwords";

export interface AssistantConnection {
  id: string;
  /** The app's own name ("Claude"), as it gave it. */
  app: string;
  /** Who in the household connected it. */
  person: string;
  mine: boolean;
  canWrite: boolean;
  createdAt: number;
  lastUsedAt: number;
}
