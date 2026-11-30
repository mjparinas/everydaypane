import { z } from "zod";

import { requestSession } from "@/server/auth";
import { loadConfig } from "@/server/config";
import { GoogleDisconnected } from "@/server/google";
import { TasksNotAllowed } from "@/server/googleTasks";
import { allowSessionMutation, json, readJson, unauthorized } from "@/server/http";
import { completeTask, mayCompleteTasks, tasksFeed } from "@/server/tasks";

// Open tasks for signed-in family members (Melvin, 2026-11-29). Completing is allowed for any list a wall widget
// with allowCheck shows — same gate as the wall, without granting full /api/display/* to family.

export async function GET(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  const { config } = await loadConfig(session.accountId);
  try {
    const data = await tasksFeed(session.accountId, config);
    return json({ ...data.value, stale: data.stale });
  } catch (error) {
    if (error instanceof GoogleDisconnected || error instanceof TasksNotAllowed)
      return json({
        updatedAt: Date.now(),
        google: { connected: false, lists: [] },
        microsoft: { connected: false, lists: [] },
        todoist: { connected: false, lists: [] },
      });
    return json({ error: "Tasks are unavailable right now" }, 502);
  }
}

const body = z.object({
  provider: z.enum(["google", "microsoft", "todoist"]).default("google"),
  list: z.string().min(1).max(255),
  task: z.string().min(1).max(255),
});

export async function POST(req: Request) {
  const session = await requestSession(req);
  if (!session) return unauthorized();
  if (!allowSessionMutation(req, session)) return json({ error: "Not allowed" }, 403);
  const parsed = body.safeParse(await readJson(req, 2000).catch(() => null));
  if (!parsed.success) return json({ error: "Bad request" }, 400);
  try {
    const { config } = await loadConfig(session.accountId);
    if (!mayCompleteTasks(config, parsed.data.provider, parsed.data.list)) return json({ error: "Not allowed" }, 403);
    const result = await completeTask(session.accountId, config, parsed.data.provider, parsed.data.list, parsed.data.task);
    return result === "ok" ? json({ ok: true }) : json({ error: "Not allowed" }, 403);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Tasks didn't answer" }, 502);
  }
}
