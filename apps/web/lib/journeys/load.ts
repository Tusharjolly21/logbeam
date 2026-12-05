import type { Goal } from "../goals/types";
import { pathMatches } from "../goals/pattern";
import { formatMoney } from "../format";
import type { PurchaseRow } from "../revenue/types";
import type { VisitorStats } from "../stats/types";
import { buildJourney } from "./build";
import type { Journey, JourneyEvent } from "./types";

/** How far back a journey looks from its end, like Tracwell-style "everything in the 30 days up to this conversion". */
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

export const PAYMENT_GOAL = "Made a payment";

/** A purchase as the last step of a journey. It happened on the page the buyer was last on. */
export function paymentStep(payment: PurchaseRow, before: readonly JourneyEvent[]): JourneyEvent {
  const last = [...before].reverse().find((e) => e.type === "pageview");
  const props: Record<string, unknown> = { amount: formatMoney(payment.amountCents, payment.currency) };
  if (payment.orderId) props.order = payment.orderId;
  return {
    id: payment.eventId,
    ts: payment.ts,
    type: "event",
    name: PAYMENT_GOAL,
    host: last?.host ?? "",
    path: last?.path ?? "",
    referrer: "",
    country: last?.country ?? "",
    device: last?.device ?? "",
    browser: last?.browser ?? "",
    os: last?.os ?? "",
    props,
  };
}

/**
 * One visitor's journey over the 30 days up to `until` (default: now). When the site has goals,
 * the first goal they completed is marked as the conversion and the facts are counted up to it.
 */
export async function loadJourney(
  stats: VisitorStats,
  goals: readonly Pick<Goal, "kind" | "match" | "name">[],
  siteId: string,
  visitorId: string,
  until: Date = new Date(),
  payment?: PurchaseRow,
): Promise<Journey | null> {
  const end = new Date((payment ? Date.parse(payment.ts) : until.getTime()) + 1);
  const found = await stats.visitorEvents(siteId, visitorId, new Date(end.getTime() - LOOKBACK_DAYS * DAY), end, MAX_JOURNEY_EVENTS);
  // A payment is the conversion of its own journey, whatever goals the site has.
  if (payment) {
    const events = [...found, paymentStep(payment, found)];
    return buildJourney(events, { until: end, matchGoal: (e) => (e.id === payment.eventId ? PAYMENT_GOAL : null) });
  }
  return buildJourney(found, { until, matchGoal: goalMatcher(goals) });
}
