import type { Goal } from "../goals/types";
import { pathMatches } from "../goals/pattern";
import { formatMoney } from "../format";
import type { PurchaseRow } from "../revenue/types";
import type { VisitorStats } from "../stats/types";
import { buildJourney } from "./build";
import type { Journey, JourneyEvent } from "./types";

/** How far back a journey looks from its end: "everything in the 30 days up to this purchase". */
export const LOOKBACK_DAYS = 30;
/** Bounds the read for a very busy visitor. */
export const MAX_JOURNEY_EVENTS = 2000;

const DAY = 86_400_000;

/** The goal an event or page view completes: the first goal that matches, or null. */
export function goalMatcher(goals: readonly Pick<Goal, "kind" | "match" | "name">[]): (e: JourneyEvent) => string | null {
  return (e) => {
    for (const g of goals) {
      if (g.kind === "event" ? e.type === "event" && e.name === g.match : e.type === "pageview" && pathMatches(g.match, e.path)) return g.name;
    }
    return null;
  };
}

/** A purchase as the last step of a journey. It happened on the page the buyer was last on. */
export function paymentStep(payment: PurchaseRow, before: readonly JourneyEvent[]): JourneyEvent {
  const last = [...before].reverse().find((e) => e.type === "pageview");
  return {
    id: payment.eventId,
    ts: payment.ts,
    type: "event",
    name: "purchase",
    host: last?.host ?? "",
    path: last?.path ?? "",
    referrer: "",
    country: last?.country ?? "",
    device: last?.device ?? "",
    browser: last?.browser ?? "",
    os: last?.os ?? "",
    props: payment.orderId ? { order: payment.orderId } : {},
  };
}

/**
 * One visitor's journey. When they bought something (`payment`, or else their first purchase in
 * the 30 days up to `until`), it is the 30 days up to that purchase and ends there. Otherwise it is
 * the 30 days up to `until` (default: now). Goals they completed on the way are marked, never an end:
 * reaching a goal is not buying.
 */
export async function loadJourney(
  stats: VisitorStats,
  goals: readonly Pick<Goal, "kind" | "match" | "name">[],
  siteId: string,
  visitorId: string,
  until: Date = new Date(),
  payment?: PurchaseRow,
): Promise<Journey | null> {
  const paid = payment ?? (await stats.visitorPurchases(siteId, visitorId, new Date(until.getTime() - LOOKBACK_DAYS * DAY), new Date(until.getTime() + 1), 1))[0];
  const end = new Date((paid ? Date.parse(paid.ts) : until.getTime()) + 1);
  const found = await stats.visitorEvents(siteId, visitorId, new Date(end.getTime() - LOOKBACK_DAYS * DAY), end, MAX_JOURNEY_EVENTS);
  const matchGoal = goalMatcher(goals);
  if (!paid) return buildJourney(found, { until, matchGoal });
  // What the buyer paid, in their own currency, as their receipt shows it.
  const amount = paid.charged ? formatMoney(paid.charged.amountCents, paid.charged.currency) : formatMoney(paid.amountCents, paid.currency);
  const journey = buildJourney([...found, paymentStep(paid, found)], { until: end, matchGoal, purchaseOf: (e) => (e.id === paid.eventId ? { amount } : null) });
  if (journey?.purchase) journey.purchase.payer = paid.payer;
  return journey;
}
