import { percentChange } from "../format";
import type { RevenueSummary } from "./types";

/** The revenue tiles of the overview. */
export interface RevenueKpis {
  currency: string;
  netCents: number;
  netChange: number | null;
  perVisitorCents: number;
  perVisitorChange: number | null;
  /** Paying customers out of unique visitors, 0..1. Counted from both periods' own visitors. */
  purchaseRate: number;
  /** Change of the purchase rate in percent; null when the earlier period had no buyers or visitors. */
  purchaseRateChange: number | null;
  /** The previous period's purchase rate, 0..1. */
  previousPurchaseRate: number;
  /** The previous period's figures in the same currency, or null when it was in another one. */
  previousNetCents: number | null;
  previousPerVisitorCents: number | null;
}

/**
 * Net revenue, revenue per visitor and purchase rate with their change against the previous period, or null
 * when the site has no revenue at all in either period (the tiles are then left out). A change
 * is only given when both periods are in the same currency and the earlier one has revenue.
 */
export function revenueKpis(current: RevenueSummary, previous: RevenueSummary, visitors: number, previousVisitors: number): RevenueKpis | null {
  if (current.currency === "" && previous.currency === "") return null;
  const currency = current.currency || previous.currency;
  const comparable = previous.currency === currency || previous.currency === "";
  const perVisitor = (net: number, v: number) => (v > 0 ? Math.round(net / v) : 0);
  const now = perVisitor(current.netCents, visitors);
  const before = perVisitor(previous.netCents, previousVisitors);
  const rate = (customers: number, v: number) => (v > 0 ? Math.min(1, customers / v) : 0);
  const rateNow = rate(current.payingCustomers, visitors);
  const rateBefore = rate(previous.payingCustomers, previousVisitors);
  return {
    currency,
    netCents: current.netCents,
    netChange: comparable && previous.netCents > 0 ? percentChange(current.netCents, previous.netCents) : null,
    perVisitorCents: now,
    perVisitorChange: comparable && before > 0 ? percentChange(now, before) : null,
    purchaseRate: rateNow,
    purchaseRateChange: rateBefore > 0 ? percentChange(rateNow, rateBefore) : null,
    previousPurchaseRate: rateBefore,
    previousNetCents: comparable ? previous.netCents : null,
    previousPerVisitorCents: comparable ? before : null,
  };
}
