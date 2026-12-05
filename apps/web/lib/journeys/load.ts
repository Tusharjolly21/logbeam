import type { Goal } from "../goals/types";
import { pathMatches } from "../goals/pattern";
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
): Promise<Journey | null> {
  const end = new Date(until.getTime() + 1);
  const events = await stats.visitorEvents(siteId, visitorId, new Date(end.getTime() - LOOKBACK_DAYS * DAY), end, MAX_JOURNEY_EVENTS);
  return buildJourney(events, { until, matchGoal: goalMatcher(goals) });
}
