import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { MealPlanner } from "@/components/MealPlanner";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileMealsPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/meals/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Meal plan</h1>
      <MealPlanner />
    </div>
  );
}
