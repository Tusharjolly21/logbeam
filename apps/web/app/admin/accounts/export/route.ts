import { toCsv } from "@/lib/export/csv";
import { adminOrNull } from "@/lib/admin/server";
import { ACCOUNTS_CSV_HEADER, accountCsvRows } from "@/lib/admin/accounts";
import { firstValues } from "@/lib/dashboard/href";
import { csvResponse, loadAccounts } from "../../admin-data";

export const dynamic = "force-dynamic";

/** The accounts the page shows (same search and filter), as CSV. A 404 for anyone but the admin. */
export async function GET(request: Request): Promise<Response> {
  if (!(await adminOrNull())) return new Response("Not found", { status: 404 });
  const now = new Date();
  const params = firstValues(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const { shown } = await loadAccounts(params, now);
  return csvResponse(
    toCsv(ACCOUNTS_CSV_HEADER, accountCsvRows(shown)),
    "accounts",
    now,
  );
}
