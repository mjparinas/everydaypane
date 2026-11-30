import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { OfflineShoppingHint } from "@/components/mobile/OfflineShopping";
import { ShoppingList } from "@/components/ShoppingList";
import { currentHouseholdSession, SESSION_COOKIE } from "@/server/auth";

export default async function MobileShoppingPage() {
  const session = await currentHouseholdSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!session) redirect("/signin/?next=/m/shopping/");
  return (
    <div className="grid gap-3">
      <h1 className="text-lg font-bold">Shopping list</h1>
      <OfflineShoppingHint />
      <ShoppingList />
    </div>
  );
}
