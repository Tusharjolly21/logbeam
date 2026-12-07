import type { DateRange } from "../range";
import type { GoalMatcher } from "../goals/types";
import type { Dimension } from "./dimensions";
import type { JourneyEvent, VisitorRow } from "../journeys/types";
import type { RevenueStats } from "../revenue/types";
import type { ActiveTimes } from "./active-times";
import type { Engagement } from "./sessions";
import type { Filter } from "./filters";

export interface Summary {
  /** Distinct pageview events (retried events are counted once). */
  pageviews: number;
  /**
   * Unique visitors. Summed per day, because in private mode the visitor id rotates every
   * day, so the same person on two days is two visitors (the same rule Plausible uses).
   */
  visitors: number;
}

export interface Point {
  /** Bucket start, ISO string. */
  t: string;
  pageviews: number;
  visitors: number;
}

export interface Row {
  /** The dimension value: page path, referrer host, country code... "" means none / unknown. */
  key: string;
  pageviews: number;
  visitors: number;
}

export interface Overview {
  summary: Summary;
  previous: Summary;
  engagement: Engagement;
  previousEngagement: Engagement;
  series: Point[];
  breakdowns: Partial<Record<Dimension, Row[]>>;
}

/** Read side of the analytics store. ClickHouse in production, memory in tests and demo mode. */
export interface StatsSource {
  /** `filters` (see filters.ts) are optional everywhere: none means all traffic. */
  summary(siteId: string, range: DateRange, filters?: readonly Filter[]): Promise<Summary>;
  /** Buckets that have not started by `now` are left out. */
  series(siteId: string, range: DateRange, now?: Date, filters?: readonly Filter[]): Promise<Point[]>;
  /** Top values of a dimension, ranked by visitors, then page views, then value. */
  breakdown(siteId: string, range: DateRange, dimension: Dimension, limit: number, filters?: readonly Filter[]): Promise<Row[]>;
}

export interface EventRow {
  /** Event name, or a property value ("" means the property is not set). */
  key: string;
  /** Distinct events. */
  events: number;
  /** Unique visitors, summed per day. */
  visitors: number;
}

/** Custom events sent with `track(name, props)`. */
export interface EventStats {
  /** Event names ranked by visitors, then events, then name. */
  eventNames(siteId: string, range: DateRange, limit: number): Promise<EventRow[]>;
  /** Top-level property keys seen on one event, most frequent first. */
  eventPropertyKeys(siteId: string, range: DateRange, name: string, limit: number): Promise<string[]>;
  /** Values of one property of one event. Strings as-is, other JSON values as JSON text. */
  eventProperty(siteId: string, range: DateRange, name: string, prop: string, limit: number): Promise<EventRow[]>;
}

export interface GoalResult {
  /** Unique visitors who converted, summed per day. */
  visitors: number;
  /** Distinct matching page views or events. */
  conversions: number;
}

export interface GoalStats {
  /** One result per goal, in the same order. Computed in one pass over the range. */
  goalConversions(siteId: string, range: DateRange, goals: readonly GoalMatcher[]): Promise<GoalResult[]>;
}

export interface FunnelStats {
  /**
   * Visitors who reached each step, in order. A visitor reaches step N when they completed
   * steps 1..N in that order on the same UTC day (private-mode ids rotate daily), with any
   * other page views or events in between. Result has one number per step, non-increasing.
   */
  funnel(siteId: string, range: DateRange, steps: readonly GoalMatcher[]): Promise<number[]>;
}

export interface EngagementStats {
  /** Sessions, bounces and visit duration for the range. Sessions are derived, see sessions.ts. */
  engagement(siteId: string, range: DateRange, filters?: readonly Filter[]): Promise<Engagement>;
}

export interface ActivityStats {
  /** Average active visitors per weekday and hour over the last 28 days in `timeZone` (an IANA name). */
  activeTimes(siteId: string, now: Date, timeZone: string): Promise<ActiveTimes>;
}

export interface VisitorStats {
  /** Visitor ids active in the range, most recently active first. `offset` pages through them. */
  visitors(siteId: string, range: DateRange, limit: number, offset: number): Promise<VisitorRow[]>;
  /** One visitor's page views and custom events in [from, to), oldest first, at most `limit`. */
  visitorEvents(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<JourneyEvent[]>;
}

/** Everything the dashboard reads. Both adapters implement all of it. */
export type AnalyticsStore = StatsSource & EventStats & GoalStats & FunnelStats & EngagementStats & ActivityStats & VisitorStats & RevenueStats;
