import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { TasksRemote } from "@/components/mobile/TasksRemote";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileTasksPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/tasks/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Tasks</h1>
      <TasksRemote />
    </div>
  );
}
