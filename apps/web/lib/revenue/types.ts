import type { DateRange } from "../range";
import type { Money, Payer } from "./props";
import type { JourneyEvent } from "../journeys/types";

/**
 * Revenue is sent by the site owner's server as "purchase" and "refund" events, never by the
 * browser, so it can be trusted. Amounts are integer minor units (cents). Properties:
 * amount_cents (integer >= 0), currency (ISO 4217, upper case), order_id (string).
 * The visitor is whoever the server names (the browser's anonymous id), so revenue needs
 * Product mode, where that id is stable.
 */
export type RevenueEventType = "purchase" | "refund";

export interface RevenueSummary {
  /** The currency every number below is in: the one with the most purchase revenue in the range (in dollars, when converting). "" when there is none. */
  currency: string;
  grossCents: number;
  refundedCents: number;
  /** gross - refunded. */
  netCents: number;
  /** Purchase events, including free (0) ones. */
  purchases: number;
  refunds: number;
  /** Distinct customers with a purchase above zero. A customer is the user id when sent, else the visitor id. */
  payingCustomers: number;
  /** Purchase and refund events in other currencies, left out of the numbers above (no exchange rate for them). */
  otherCurrencyEvents: number;
  /** Purchase and refund events in other currencies counted above at the day's exchange rate, so the totals are close, not exact. */
  convertedEvents: number;
  /** The day of the exchange rates used for `convertedEvents`, YYYY-MM-DD; "" when nothing was converted. */
  ratesDate: string;
}

export const NO_REVENUE: RevenueSummary = {
  currency: "",
  grossCents: 0,
  refundedCents: 0,
  netCents: 0,
  purchases: 0,
  refunds: 0,
  payingCustomers: 0,
  otherCurrencyEvents: 0,
  convertedEvents: 0,
  ratesDate: "",
};

export interface PurchaseRow {
  eventId: string;
  visitorId: string;
  /** User id when the server sent one, else the visitor id. */
  customer: string;
  /** ISO timestamp, UTC. */
  ts: string;
  amountCents: number;
  currency: string;
  orderId: string;
  /** Who paid, as the payment provider knows them (Dodo, Stripe, Polar); null when it did not say. */
  payer: Payer | null;
  /**
   * What the buyer was charged when it was in another currency than `currency`: then amountCents and currency
   * are what the provider credits the merchant for it (Dodo's settlement). Null when nothing was converted.
   */
  charged: Money | null;
}

/** What revenue can be attributed to. All use the visitor's first page view in the 30 days before the purchase. */
export type AttributionBy = "source" | "landing" | "campaign";
export const ATTRIBUTION_BYS: readonly AttributionBy[] = ["source", "landing", "campaign"];

export function isAttributionBy(v: unknown): v is AttributionBy {
  return typeof v === "string" && (ATTRIBUTION_BYS as readonly string[]).includes(v);
}

export interface AttributionRow {
  /** Source host, landing path or campaign. "" when the visitor has no earlier page view or no value. */
  key: string;
  revenueCents: number;
  purchases: number;
  customers: number;
}

/**
 * What the buyers behind one attribution row are broken down by in its drill-down. Each is read
 * from the same first page view the row was attributed to, since purchases come from the
 * server and carry no browser, country or page of their own.
 */
export type BuyerDimension = "source" | "landing" | "country" | "device" | "browser" | "os";
export const BUYER_DIMENSIONS: readonly BuyerDimension[] = ["source", "landing", "country", "device", "browser", "os"];

/** The drill-down of one attribution row: its totals and each breakdown, best first. */
export interface AttributionDetail {
  /** All of the row's payments together; `key` is the row's key. */
  total: AttributionRow;
  breakdowns: Record<BuyerDimension, AttributionRow[]>;
}

/** A page of the events of several visitors, oldest first within each visitor. */
export interface VisitorEvent extends JourneyEvent {
  visitorId: string;
}

/** The revenue part of the store. */
export interface RevenueStats {
  revenueSummary(siteId: string, range: DateRange): Promise<RevenueSummary>;
  /** Purchases (not refunds) in the range, newest first. */
  purchases(siteId: string, range: DateRange, limit: number, offset: number): Promise<PurchaseRow[]>;
  /** Net revenue of one currency by first touch. Refunds count against the touch of the same visitor. */
  attribution(siteId: string, range: DateRange, by: AttributionBy, currency: string, limit: number): Promise<AttributionRow[]>;
  /**
   * The payments attributed to `key` (as `attribution` with the same `by` groups them), broken
   * down by each buyer dimension, at most `limit` rows per dimension.
   */
  attributionDetail(siteId: string, range: DateRange, by: AttributionBy, key: string, currency: string, limit: number): Promise<AttributionDetail>;
  /** Page views and custom events of several visitors in [from, to), for "before payment" lookups. Bounded by `limit`. */
  eventsOfVisitors(siteId: string, visitorIds: readonly string[], from: Date, to: Date, limit: number): Promise<VisitorEvent[]>;
}

/** Look-back for first touch and for "before payment". */
export const ATTRIBUTION_LOOKBACK_DAYS = 30;
