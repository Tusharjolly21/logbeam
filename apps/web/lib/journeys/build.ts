import { SESSION_GAP_SECONDS } from "../stats/sessions";
import type { Conversion, Journey, JourneyEvent, JourneyStep, JourneyVisit } from "./types";

export interface BuildOptions {
  /** Ignore everything after this instant (inclusive): the journey up to a conversion. */
  until?: Date;
  /** Names the goal an event or page view completes, or null. The first match is the conversion. */
  matchGoal?: (e: JourneyEvent) => string | null;
}

const ms = (iso: string) => Date.parse(iso);

/** Referrer shown for a visit: the stored host, or "" (direct) when it is the site itself. */
const cameFromOf = (e: JourneyEvent) => (e.referrer === e.host ? "" : e.referrer);

/**
 * Turns one visitor's events into visits and steps. A new visit starts after more than 30
 * minutes without an event (the same rule as session stats, but not reset at midnight, since
 * product-mode visitors keep their id across days). Time on a page is the gap until the next
 * step in the same visit, so the last step of a visit has none. With `matchGoal`, the journey
 * stops at the first matching step, which is its conversion.
 */
export function buildJourney(input: readonly JourneyEvent[], { until, matchGoal }: BuildOptions = {}): Journey | null {
  const seen = new Set<string>();
  const events = input
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .filter((e) => until === undefined || ms(e.ts) <= until.getTime())
    .sort((a, b) => ms(a.ts) - ms(b.ts) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const goalOf = matchGoal ?? (() => null);
  const conversionIndex = events.findIndex((e) => goalOf(e) !== null);
  // A journey ends at its conversion: what came after is not part of how they got there.
  if (conversionIndex >= 0) events.length = conversionIndex + 1;
  const first = events[0];
  if (!first) return null;
  const conversionEvent = conversionIndex >= 0 ? events[conversionIndex] : undefined;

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
        conversion: e === conversionEvent,
      };
    });
    const firstView = group.find((e) => e.type === "pageview") ?? group[0]!;
    return {
      start: group[0]!.ts,
      referrer: cameFromOf(firstView),
      durationSeconds: Math.floor((ms(group[group.length - 1]!.ts) - ms(group[0]!.ts)) / 1000),
      steps,
    };
  });

  const firstView = events.find((e) => e.type === "pageview");
  const client = (pick: (e: JourneyEvent) => string) => events.map(pick).find(Boolean) ?? "";
  const conversion: Conversion | null = conversionEvent
    ? {
        ts: conversionEvent.ts,
        path: conversionEvent.path,
        goal: goalOf(conversionEvent),
        afterFirstSeenSeconds: Math.floor((ms(conversionEvent.ts) - ms(first.ts)) / 1000),
      }
    : null;
  const before = conversionEvent ? events.slice(0, events.indexOf(conversionEvent)) : events;

  return {
    firstSeen: first.ts,
    cameFrom: cameFromOf(firstView ?? first),
    landedOn: firstView?.path ?? "",
    country: client((e) => e.country),
    device: client((e) => e.device),
    browser: client((e) => e.browser),
    os: client((e) => e.os),
    conversion,
    pagesBefore: before.filter((e) => e.type === "pageview").length,
    visitCount: visits.length,
    stepCount: events.length,
    visits,
  };
}
