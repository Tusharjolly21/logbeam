import { buildJourney } from "../journeys/build";
import type { Journey } from "../journeys/types";
import type { Money } from "./props";
import type { PurchaseRow, VisitorEvent } from "./types";

/** A purchase with what the buyer did before paying. */
export interface PurchasingJourney {
  purchase: PurchaseRow;
  /** The visitor's first page view in the look-back, "" when they have none before paying. */
  cameFrom: string;
  landedOn: string;
  country: string;
  /** Page views before paying. */
  pagesBefore: number;
  visitCount: number;
  /** Seconds from the visitor's first event to the payment; null when nothing came before. */
  timeToPaySeconds: number | null;
  /** True when the visitor was seen at all before paying. */
  known: boolean;
  /** About what the payment counts for in the totals' currency, at the day's exchange rate, when it was paid in another one. */
  converted?: Money;
}

/**
 * Joins purchases with the events their visitors left before paying. `events` may hold many
 * visitors; each purchase only looks at its own visitor's events up to the payment time.
 */
export function purchasingJourneys(purchases: readonly PurchaseRow[], events: readonly VisitorEvent[]): PurchasingJourney[] {
  const byVisitor = new Map<string, VisitorEvent[]>();
  for (const e of events) {
    const list = byVisitor.get(e.visitorId);
    if (list) list.push(e);
    else byVisitor.set(e.visitorId, [e]);
  }
  return purchases.map((purchase) => {
    const journey: Journey | null = buildJourney(byVisitor.get(purchase.visitorId) ?? [], { until: new Date(purchase.ts) });
    return {
      purchase,
      cameFrom: journey?.cameFrom ?? "",
      landedOn: journey?.landedOn ?? "",
      country: journey?.country ?? "",
      pagesBefore: journey?.pagesBefore ?? 0,
      visitCount: journey?.visitCount ?? 0,
      timeToPaySeconds: journey ? Math.max(0, Math.floor((Date.parse(purchase.ts) - Date.parse(journey.firstSeen)) / 1000)) : null,
      known: journey !== null,
    };
  });
}
