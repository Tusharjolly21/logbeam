import { toCsv } from "@/lib/export/csv";
import { adminOrNull } from "@/lib/admin/server";
import { WAITLIST_CSV_HEADER, waitlistCsvRows } from "@/lib/admin/waitlist";
import { firstValues } from "@/lib/dashboard/href";
import { csvResponse, loadWaitlist } from "../../admin-data";

export const dynamic = "force-dynamic";

/** The waitlist the page shows (same search and filter), as CSV. A 404 for anyone but the admin. */
export async function GET(request: Request): Promise<Response> {
  if (!(await adminOrNull())) return new Response("Not found", { status: 404 });
  const now = new Date();
  const params = firstValues(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const { shown } = await loadWaitlist(params);
  return csvResponse(
    toCsv(WAITLIST_CSV_HEADER, waitlistCsvRows(shown)),
    "waitlist",
    now,
  );
}
