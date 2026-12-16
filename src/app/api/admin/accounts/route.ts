import { requireStaff, staffEnabled } from "@/server/adminAuth";
import { json, notFound } from "@/server/http";
import { listHouseholdsForStaff, staffHouseholdRow } from "@/server/staffAccounts";

/** Platform ops: every household (also available as GET /api/admin/households/). */
export async function GET(req: Request) {
  if (!staffEnabled()) return notFound();
  const gate = await requireStaff(req);
  if ("response" in gate) return gate.response;
  const households = await listHouseholdsForStaff();
  return json({
    staff: gate.staff,
    households: households.map(staffHouseholdRow),
  });
}
