import "server-only";

import { openReportCount } from "./adminReports";
import { revenueSummary } from "./adminRevenue";
import { derivedTodo, listManualTasks } from "./adminTodo";
import { query } from "./db";

export async function overviewStats(days: number) {
  const end = Date.now();
  const start = end - days * 86_400_000;
  const prevStart = start - days * 86_400_000;
  const countAccounts = async (from: number, to: number) =>
    Number(
      (await query<{ n: number }>("SELECT COUNT(*) AS n FROM accounts WHERE created_at >= ? AND created_at < ?", [from, to]))[0]?.n ?? 0,
    );
  const countDisplays = async (from: number, to: number) =>
    Number(
      (
        await query<{ n: number }>(
          "SELECT COUNT(*) AS n FROM devices WHERE created_at >= ? AND created_at < ? AND COALESCE(is_test,0) = 0",
          [from, to],
        )
      )[0]?.n ?? 0,
    );
  const signups = await countAccounts(start, end);
  const prevSignups = await countAccounts(prevStart, start);
  const displays = await countDisplays(start, end);
  const prevDisplays = await countDisplays(prevStart, start);
  const revenue = await revenueSummary();
  const todo = await derivedTodo();
  const tasks = await listManualTasks();
  const pct = (a: number, b: number) => (b === 0 ? null : ((a - b) / b) * 100);
  const daily = await query<{ day: string; n: number }>(
    `SELECT date(created_at/1000, 'unixepoch') AS day, COUNT(*) AS n
     FROM accounts WHERE created_at >= ? AND created_at < ?
     GROUP BY day ORDER BY day ASC`,
    [start, end],
  );
  const recent = await query<{ name: string; at: number; account_id: string | null }>(
    `SELECT name, at, account_id FROM admin_events
     WHERE name IN ('household_created', 'display_created', 'household_upgraded', 'trial_started')
     ORDER BY at DESC LIMIT 12`,
  );
  const milestones: string[] = [];
  const marks = new Set([1, 10, 25, 50, 100, 250, 500, 1000]);
  if (marks.has(revenue.paid)) milestones.push(revenue.paid === 1 ? "First paid household" : `${revenue.paid} paid households`);
  const totalAccounts = revenue.free + revenue.paid;
  if (marks.has(totalAccounts)) milestones.push(`${totalAccounts} household${totalAccounts === 1 ? "" : "s"} signed up`);
  return {
    signups,
    signupsDelta: pct(signups, prevSignups),
    signupsFromZero: prevSignups === 0 && signups > 0,
    displays,
    displaysDelta: pct(displays, prevDisplays),
    displaysFromZero: prevDisplays === 0 && displays > 0,
    free: revenue.free,
    paid: revenue.paid,
    grossMrr: revenue.grossMrr,
    openReports: await openReportCount(),
    milestones,
    recent: recent.map((r) => ({ name: r.name, at: Number(r.at), accountId: r.account_id })),
    needsYou: [
      ...todo.slice(0, 5),
      ...tasks.slice(0, 3).map((t) => ({ key: t.id, kind: "people" as const, title: t.text, detail: "Manual task", href: "To Do" })),
    ],
    dailySignups: daily.map((d) => ({ day: d.day, n: Number(d.n) })),
  };
}
