import { NO_REVENUE, type RevenueSummary } from "./types";

/** One group of revenue events as read from the store: a currency and an event type. */
export interface RevenueGroup {
  currency: string;
  type: "purchase" | "refund";
  events: number;
  cents: number;
  /** Distinct customers with a purchase above zero (0 for refunds). */
  payingCustomers: number;
}

/**
 * Combines per-currency groups into one summary in the currency with the most purchase revenue
 * (ties go to the alphabetically first). Events in other currencies are only counted, never
 * converted, so the numbers are never a guess.
 */
export function summarizeRevenue(groups: readonly RevenueGroup[]): RevenueSummary {
  if (groups.length === 0) return NO_REVENUE;
  const gross = new Map<string, number>();
  for (const g of groups) gross.set(g.currency, (gross.get(g.currency) ?? 0) + (g.type === "purchase" ? g.cents : 0));
  const currency = [...gross].sort(([ca, a], [cb, b]) => b - a || (ca < cb ? -1 : ca > cb ? 1 : 0))[0]![0];
  let out: RevenueSummary = { ...NO_REVENUE, currency };
  for (const g of groups) {
    if (g.currency !== currency) {
      out = { ...out, otherCurrencyEvents: out.otherCurrencyEvents + g.events };
    } else if (g.type === "purchase") {
      out = { ...out, grossCents: out.grossCents + g.cents, purchases: out.purchases + g.events, payingCustomers: out.payingCustomers + g.payingCustomers };
    } else {
      out = { ...out, refundedCents: out.refundedCents + g.cents, refunds: out.refunds + g.events };
    }
  }
  return { ...out, netCents: out.grossCents - out.refundedCents };
}
