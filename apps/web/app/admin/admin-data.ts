import "server-only";
import { DEFAULT_CATALOG } from "@logbeam/billing";
import {
  filterAccounts,
  parseAccountFilter,
  toAccountView,
  type AccountView,
} from "@/lib/admin/accounts";
import { adminReader } from "@/lib/admin/server";
import { toRevenueRow, type RevenueRow } from "@/lib/admin/revenue";
import type { SubscriptionRecord } from "@/lib/admin/types";
import {
  filterWaitlist,
  parseWaitlistFilter,
  toWaitlistView,
  type WaitlistView,
} from "@/lib/admin/waitlist";
import type { SearchParams } from "@/lib/dashboard/href";

/** Every account as the page shows it, and the slice the search and filter in `params` pick. */
export async function loadAccounts(
  params: SearchParams,
  now: Date,
): Promise<{
  all: AccountView[];
  shown: AccountView[];
  query: string;
  filter: ReturnType<typeof parseAccountFilter>;
}> {
  const all = (await adminReader().accounts(now)).map((r) =>
    toAccountView(r, DEFAULT_CATALOG, now),
  );
  const query = (params.q ?? "").slice(0, 100);
  const filter = parseAccountFilter(params.show);
  return { all, shown: filterAccounts(all, query, filter), query, filter };
}

export async function loadWaitlist(
  params: SearchParams,
): Promise<{
  all: WaitlistView[];
  shown: WaitlistView[];
  query: string;
  filter: ReturnType<typeof parseWaitlistFilter>;
}> {
  const all = (await adminReader().waitlist()).map(toWaitlistView);
  const query = (params.q ?? "").slice(0, 100);
  const filter = parseWaitlistFilter(params.show);
  return { all, shown: filterWaitlist(all, query, filter), query, filter };
}

/** A CSV download named for today, never cached (it holds people's emails). */
export function csvResponse(body: string, name: string, now: Date): Response {
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="logbeam-${name}-${now.toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}

/** Every workspace with a plan, and the same rows as the revenue page shows them (same order). */
export async function loadRevenue(now: Date): Promise<{ subs: SubscriptionRecord[]; rows: RevenueRow[] }> {
  const subs = await adminReader().subscriptions();
  return { subs, rows: subs.map((s) => toRevenueRow(s, DEFAULT_CATALOG, now)) };
}
