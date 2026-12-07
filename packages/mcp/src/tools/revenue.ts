import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ATTRIBUTIONS, type Attribution, type RevenueTotals } from "../ports";
import { change, limit, ok, periodShape, READ_ONLY, scopedTool, siteId, type SiteArgs, type ToolDeps } from "./shared";

/** Minor units to major units in the currency's own precision (2 for USD, 0 for JPY). */
export function toMajor(cents: number, currency: string): number {
  let digits = 2;
  try {
    digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    // Unknown code: keep two decimals.
  }
  return Math.round(cents) / 10 ** digits;
}

const KEY_NAME: Record<Attribution, string> = { source: "source", landing: "landing_page", campaign: "utm_campaign" };

function totals(t: RevenueTotals, currency: string) {
  return {
    net: toMajor(t.netCents, currency),
    gross: toMajor(t.grossCents, currency),
    refunded: toMajor(t.refundedCents, currency),
    purchases: t.purchases,
    refunds: t.refunds,
    paying_customers: t.payingCustomers,
  };
}

/** Revenue from payment providers and server-sent purchase events, with first-touch attribution. */
export function registerRevenueTools(server: McpServer, deps: ToolDeps): void {
  const scoped = scopedTool(deps);
  server.registerTool(
    "get_revenue",
    {
      title: "Revenue",
      description:
        "Revenue of a site: net (purchases minus refunds), gross, refunds, purchases and paying customers, the change against the previous window, " +
        "revenue per visitor, and net revenue attributed to each buyer's first touch: by source (referrer), landing page or UTM campaign. " +
        "Amounts are in the main currency's units (e.g. dollars). has_revenue false means no sales were recorded.",
      inputSchema: { site_id: siteId, attribute_by: z.enum(ATTRIBUTIONS).optional().describe("Attribution: source (default), landing or campaign."), ...periodShape, limit },
      annotations: READ_ONLY,
    },
    scoped("get_revenue", async (site, period, args: SiteArgs & { attribute_by?: Attribution; limit?: number }) => {
      const by = args.attribute_by ?? "source";
      const r = await deps.reader.revenue(site, period, by, args.limit ?? 10);
      const currency = r.current.currency || r.previous.currency;
      if (!currency) return ok({ site_id: site, period: r.period, has_revenue: false });
      const comparable = r.previous.currency === "" || r.previous.currency === currency;
      const empty = r.attribution.length === 0;
      return ok({
        site_id: site,
        period: r.period,
        has_revenue: true,
        currency,
        current: totals(r.current, currency),
        previous: comparable ? totals(r.previous, currency) : null,
        change_percent: comparable ? { net: change(r.current.netCents, r.previous.netCents), purchases: change(r.current.purchases, r.previous.purchases) } : null,
        revenue_per_visitor: r.visitors > 0 ? toMajor(r.current.netCents / r.visitors, currency) : null,
        attributed_by: by,
        attribution: empty
          ? []
          : r.attribution.map((a) => ({ [KEY_NAME[by]]: a.key === "" ? "(none)" : a.key, net: toMajor(a.revenueCents, currency), purchases: a.purchases, customers: a.customers })),
      });
    }),
  );
}
