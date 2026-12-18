import { SESSION_GAP_SECONDS } from "../stats/sessions";
import { returnedFromCheckout, sourceOf } from "../stats/source";
import type { GoalReached, Journey, JourneyEvent, JourneyStep, JourneyVisit, Purchase, StepPurchase } from "./types";

export interface BuildOptions {
  /** Ignore everything after this instant (inclusive). */
  until?: Date;
  /** Names the goal an event or page view completes, or null. Goal steps are marked, never an end. */
  matchGoal?: (e: JourneyEvent) => string | null;
  /** What an event paid, when it is a purchase, or null. The first purchase ends the journey. */
  purchaseOf?: (e: JourneyEvent) => StepPurchase | null;
}

const ms = (iso: string) => Date.parse(iso);

/** Referrer shown for a visit: the stored host, or "" (direct) for the site itself or a payment checkout. */
const cameFromOf = (e: JourneyEvent) => sourceOf(e.referrer, e.host);

/**
 * Turns one visitor's events into visits and steps. A new visit starts after more than 30
 * minutes without an event (the same rule as session stats, but not reset at midnight, since
 * product-mode visitors keep their id across days). Time on a page is the gap until the next
 * step in the same visit, so the last step of a visit has none. With `matchGoal`, steps that
 * complete a goal are marked. With `purchaseOf`, the journey stops at the first purchase: what
 * came after is not part of how they got there. Country, device, browser and OS are the latest
 * known (at the purchase, when there is one), so a visitor who moved shows where they are now.
 */
export function buildJourney(input: readonly JourneyEvent[], { until, matchGoal, purchaseOf }: BuildOptions = {}): Journey | null {
  const seen = new Set<string>();
  const events = input
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .filter((e) => until === undefined || ms(e.ts) <= until.getTime())
    .sort((a, b) => ms(a.ts) - ms(b.ts) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const goalOf = matchGoal ?? (() => null);
  const paidOf = purchaseOf ?? (() => null);
  const purchaseIndex = events.findIndex((e) => paidOf(e) !== null);
  if (purchaseIndex >= 0) events.length = purchaseIndex + 1;
  const first = events[0];
  if (!first) return null;
  const purchaseEvent = purchaseIndex >= 0 ? events[purchaseIndex] : undefined;
  const after = (e: JourneyEvent) => Math.floor((ms(e.ts) - ms(first.ts)) / 1000);
  // The purchase step is the purchase, even when a goal also matches it.
  const goalNames = new Map(events.map((e) => [e, e === purchaseEvent ? null : goalOf(e)]));

  const groups: JourneyEvent[][] = [];
  for (const e of events) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    if (group && last && (ms(e.ts) - ms(last.ts)) / 1000 <= SESSION_GAP_SECONDS) group.push(e);
    else groups.push([e]);
  }

  const visits: JourneyVisit[] = groups.map((group) => {
    const steps: JourneyStep[] = group.map((e, i) => {
      const next = group[i + 1];
      return {
        id: e.id,
        ts: e.ts,
        kind: e.type,
        path: e.path,
        name: e.type === "event" ? e.name : "",
        props: e.props,
        stayedSeconds: next ? Math.floor((ms(next.ts) - ms(e.ts)) / 1000) : null,
        goal: goalNames.get(e) ?? null,
        purchase: e === purchaseEvent ? paidOf(e) : null,
      };
    });
    const firstView = group.find((e) => e.type === "pageview") ?? group[0]!;
    return {
      start: group[0]!.ts,
      referrer: cameFromOf(firstView),
      fromCheckout: returnedFromCheckout(firstView.referrer),
      durationSeconds: Math.floor((ms(group[group.length - 1]!.ts) - ms(group[0]!.ts)) / 1000),
      steps,
    };
  });

  const firstView = events.find((e) => e.type === "pageview");
  // Where they are and what they use now: the latest event that says, as the live feed shows it.
  const latestFirst = [...events].reverse();
  const client = (pick: (e: JourneyEvent) => string) => latestFirst.map(pick).find(Boolean) ?? "";
  const countries = [...new Set(latestFirst.map((e) => e.country).filter(Boolean))];
  const purchase: Purchase | null = purchaseEvent
    ? { ts: purchaseEvent.ts, path: purchaseEvent.path, amount: paidOf(purchaseEvent)!.amount, afterFirstSeenSeconds: after(purchaseEvent) }
    : null;
  const goals: GoalReached[] = [];
  for (const e of events) {
    const goal = goalNames.get(e) ?? null;
    if (goal !== null && !goals.some((g) => g.goal === goal)) goals.push({ goal, ts: e.ts, path: e.path, afterFirstSeenSeconds: after(e) });
  }
  const before = purchaseEvent ? events.slice(0, purchaseIndex) : events;

  return {
    firstSeen: first.ts,
    cameFrom: cameFromOf(firstView ?? first),
    landedOn: firstView?.path ?? "",
    country: countries[0] ?? "",
    countries,
    device: client((e) => e.device),
    browser: client((e) => e.browser),
    os: client((e) => e.os),
    purchase,
    goals,
    pagesBefore: before.filter((e) => e.type === "pageview").length,
    visitCount: visits.length,
    stepCount: events.length,
    visits,
  };
}
