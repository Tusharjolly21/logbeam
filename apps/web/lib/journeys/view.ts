import { formatSpan } from "../format";
import type { Journey } from "./types";

/**
 * Width of a time-on-page bar, 0.06 to 1. Square-root scaled against the longest stay of the
 * journey, so a 5 second page still shows next to a 3 minute one.
 */
export function stayRatio(seconds: number, longest: number): number {
  if (longest <= 0 || seconds <= 0) return 0.06;
  return Math.min(1, Math.max(0.06, Math.sqrt(seconds / longest)));
}

/** The longest time on a single page across all visits, 0 when no step has one. */
export function longestStay(journey: Journey): number {
  return Math.max(0, ...journey.visits.flatMap((v) => v.steps.map((s) => (s.kind === "pageview" ? (s.stayedSeconds ?? 0) : 0))));
}

/** Seconds between the end of one visit and the start of the next. */
export function gapBetween(prev: Journey["visits"][number], next: Journey["visits"][number]): number {
  const end = Date.parse(prev.steps[prev.steps.length - 1]!.ts);
  return Math.max(0, Math.floor((Date.parse(next.start) - end) / 1000));
}

/** How long after their first visit something happened, in plain words. */
export function sinceFirstVisit(seconds: number): string {
  return seconds < 1 ? "Right when they arrived" : `${formatSpan(seconds)} after their first visit`;
}
