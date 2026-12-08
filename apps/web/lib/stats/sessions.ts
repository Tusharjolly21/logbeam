/**
 * Sessions are derived from events, because private mode has no session ids: one visitor on
 * one day in the site's time zone (their id rotates at its midnight), split wherever two events are more than 30
 * minutes apart. Both adapters follow these rules (the ClickHouse query mirrors `sessionize`).
 */

export const SESSION_GAP_SECONDS = 30 * 60;

export interface SessionEvent {
  /** Retried events share an id and count once. */
  id: string;
  /** Epoch milliseconds. */
  t: number;
  kind: "pageview" | "event";
}

export interface Session {
  start: number;
  end: number;
  pageviews: number;
  events: number;
}

/** Splits one visitor-day of events into sessions, in time order. */
export function sessionize(input: readonly SessionEvent[], gapSeconds = SESSION_GAP_SECONDS): Session[] {
  const seen = new Set<string>();
  const sorted = input.filter((e) => !seen.has(e.id) && seen.add(e.id)).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const sessions: Session[] = [];
  let last: Session | undefined;
  for (const e of sorted) {
    if (!last || (e.t - last.end) / 1000 > gapSeconds) {
      last = { start: e.t, end: e.t, pageviews: 0, events: 0 };
      sessions.push(last);
    }
    last.end = e.t;
    if (e.kind === "pageview") last.pageviews += 1;
    else last.events += 1;
  }
  return sessions;
}

/** Visit-level numbers for a period. */
export interface Engagement {
  sessions: number;
  /** Sessions with a single page view and no custom event. */
  bounces: number;
  /** Median seconds between a session's first and last event, over sessions with 2+ events. Null if there are none. */
  medianDurationSeconds: number | null;
}

export const NO_ENGAGEMENT: Engagement = { sessions: 0, bounces: 0, medianDurationSeconds: null };

export function summarizeSessions(sessions: readonly Session[]): Engagement {
  const durations = sessions
    .filter((s) => s.pageviews + s.events > 1)
    .map((s) => Math.floor((s.end - s.start) / 1000))
    .sort((a, b) => a - b);
  return {
    sessions: sessions.length,
    bounces: sessions.filter((s) => s.pageviews === 1 && s.events === 0).length,
    medianDurationSeconds: durations.length ? durations[Math.floor((durations.length - 1) / 2)]! : null,
  };
}

/** Bounces divided by sessions, 0..1. Null when there are no sessions. */
export function bounceRate(e: Engagement): number | null {
  return e.sessions === 0 ? null : e.bounces / e.sessions;
}
