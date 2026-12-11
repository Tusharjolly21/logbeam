import { convertCents, type ExchangeRates } from "./rates";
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
 * Combines per-currency groups into one summary in the currency with the most purchase revenue (ties go to
 * the alphabetically first). With exchange rates, "most" is compared in dollars and the other currencies are
 * converted into it and counted (`convertedEvents`). Without rates, or for a currency the rates lack, events
 * in other currencies are only counted (`otherCurrencyEvents`), never guessed.
 * Paying customers are added up per currency, so one buyer who paid in two currencies counts twice.
 */
export function summarizeRevenue(groups: readonly RevenueGroup[], rates: ExchangeRates | null = null): RevenueSummary {
  if (groups.length === 0) return NO_REVENUE;
  const gross = new Map<string, number>();
  for (const g of groups) {
    if (g.type !== "purchase") continue;
    gross.set(g.currency, (gross.get(g.currency) ?? 0) + (convertCents(g.cents, g.currency, "USD", rates) ?? (rates ? 0 : g.cents)));
  }
  if (gross.size === 0) for (const g of groups) gross.set(g.currency, 0);
  const currency = [...gross].sort(([ca, a], [cb, b]) => b - a || (ca < cb ? -1 : ca > cb ? 1 : 0))[0]![0];
  let out: RevenueSummary = { ...NO_REVENUE, currency };
  for (const g of groups) {
    const cents = convertCents(g.cents, g.currency, currency, rates);
    if (cents === null) {
      out = { ...out, otherCurrencyEvents: out.otherCurrencyEvents + g.events };
      continue;
    }
    if (g.currency !== currency) out = { ...out, convertedEvents: out.convertedEvents + g.events, ratesDate: rates!.date };
    if (g.type === "purchase") {
      out = { ...out, grossCents: out.grossCents + cents, purchases: out.purchases + g.events, payingCustomers: out.payingCustomers + g.payingCustomers };
    } else {
      out = { ...out, refundedCents: out.refundedCents + cents, refunds: out.refunds + g.events };
    }
  }
  return { ...out, netCents: out.grossCents - out.refundedCents };
}
