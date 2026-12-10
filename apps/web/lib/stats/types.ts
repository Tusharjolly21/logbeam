import type { PathStats } from "./paths";
import type { VitalsStats } from "./vitals";
import type { ScrollStats } from "./scroll";
import type { ProblemStats } from "./problems";
import type { PageStats } from "./page-flow";
import type { DateRange } from "../range";
import type { GoalMatcher } from "../goals/types";
import type { VisitorSort } from "./visitor-sort";
import type { Dimension } from "./dimensions";
import type { JourneyEvent, VisitorRow } from "../journeys/types";
import type { PurchaseRow, RevenueStats } from "../revenue/types";
import type { ActiveTimes } from "./active-times";
import type { Engagement } from "./sessions";
import type { Filter } from "./filters";
import type { ReturningStats } from "./returning";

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

/** One occurrence of a custom event, for the event drawer's recent list. */
export interface EventOccurrence {
  id: string;
  /** ISO timestamp, UTC. */
  ts: string;
  visitorId: string;
  /** Page it was sent from. */
  path: string;
  props: Record<string, unknown>;
}

/** Everything the event drawer shows about one custom event over a period. */
export interface EventDetail {
  /** Distinct events, and unique visitors summed per day. */
  events: number;
  visitors: number;
  /** Events per bucket (hours for one day, days otherwise), zero where none. */
  series: { t: string; events: number }[];
  /** Where it fired, by page path. */
  pages: EventRow[];
  /**
   * Where the visits it happened in came from: each visit (visitor-day) with the event counts
   * once as a visitor under the source of its first page view ("" for direct or no page view).
   */
  sources: EventRow[];
  devices: EventRow[];
  countries: EventRow[];
  /** Newest first. A retried event appears once. */
  recent: EventOccurrence[];
}

/** Custom events sent with `track(name, props)`. */
export interface EventStats {
  /** Event names ranked by visitors, then events, then name. */
  eventNames(siteId: string, range: DateRange, limit: number): Promise<EventRow[]>;
  /** Top-level property keys seen on one event, most frequent first. */
  eventPropertyKeys(siteId: string, range: DateRange, name: string, limit: number): Promise<string[]>;
  /** Values of one property of one event. Strings as-is, other JSON values as JSON text. */
  eventProperty(siteId: string, range: DateRange, name: string, prop: string, limit: number): Promise<EventRow[]>;
  /** The event drawer: totals, chart, pages, sources, audience and the `recentLimit` latest occurrences. Lists hold at most `limit` rows. */
  eventDetail(siteId: string, range: DateRange, name: string, limit: number, recentLimit: number, now?: Date): Promise<EventDetail>;
}

export interface GoalResult {
  /** Unique visitors who converted, summed per day. */
  visitors: number;
  /** Distinct matching page views or events. */
  conversions: number;
}

/** Everything the goal page shows about one goal over a period. Rows are ranked like EventRow lists; `events` there are conversions. */
export interface GoalDetail extends GoalResult {
  /** Converting visitors and conversions per bucket (hours for one day, days otherwise), zero where none. */
  series: { t: string; visitors: number; conversions: number }[];
  /** Where it happened: the matching page (page goals) or the page the event was sent from (event goals). */
  pages: EventRow[];
  /**
   * Visits (visitor-days) that converted, under the source of their first page view ("" for direct or no
   * page view). `visitors` here counts visits, the same unit as the Sources breakdown.
   */
  sources: EventRow[];
  devices: EventRow[];
  countries: EventRow[];
}

export interface GoalStats {
  /** One result per goal, in the same order. Computed in one pass over the range. */
  goalConversions(siteId: string, range: DateRange, goals: readonly GoalMatcher[]): Promise<GoalResult[]>;
  /** The goal page: totals, chart, and where conversions happened and came from. Lists hold at most `limit` rows. */
  goalDetail(siteId: string, range: DateRange, goal: GoalMatcher, limit: number, now?: Date): Promise<GoalDetail>;
}

export interface FunnelCounts {
  /** Visitors who reached each step, one number per step, non-increasing. */
  reached: number[];
  /** Mean time from the first step to the last among visitors who completed it, in ms; null when nobody did. */
  avgCompletionMs: number | null;
}

export interface FunnelStats {
  /**
   * A visitor reaches step N when they completed steps 1..N in that order, each within
   * `windowDays` of step 1, with any other page views or events in between. With a 1 day window
   * the steps must also fall on one day in the site's time zone (private-mode ids rotate daily, so that is all a
   * private-mode visitor can have); longer windows follow one visitor across days, which needs
   * Product mode ids to mean anything.
   */
  funnel(siteId: string, range: DateRange, steps: readonly GoalMatcher[], windowDays?: number): Promise<FunnelCounts>;
}

export interface EngagementStats {
  /** Sessions, bounces and visit duration for the range. Sessions are derived, see sessions.ts. */
  engagement(siteId: string, range: DateRange, filters?: readonly Filter[]): Promise<Engagement>;
}

export interface ActivityStats {
  /** Average active visitors per weekday and hour over the last 28 days in `timeZone` (an IANA name). */
  activeTimes(siteId: string, now: Date, timeZone: string): Promise<ActiveTimes>;
}

export interface VisitorListOptions {
  goal?: GoalMatcher;
  sort?: VisitorSort;
}

export interface VisitorStats {
  /**
   * Visitor ids active in the range, most recently active first. `offset` pages through them.
   * With `goal`, only visitors who completed it in the range; their rows still sum all their activity.
   * `sort` picks the order (default: most recently active first).
   */
  visitors(siteId: string, range: DateRange, limit: number, offset: number, options?: VisitorListOptions): Promise<VisitorRow[]>;
  /** One visitor's page views and custom events in [from, to), oldest first, at most `limit`. */
  visitorEvents(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<JourneyEvent[]>;
  /** One visitor's purchases (not refunds) in [from, to), oldest first, at most `limit`. Retried deliveries count once. */
  visitorPurchases(siteId: string, visitorId: string, from: Date, to: Date, limit: number): Promise<PurchaseRow[]>;
}

/** One session (see sessions.ts): a visitor's events with no gap over 30 minutes, within one day in the site's time zone. */
export interface SessionRow {
  visitorId: string;
  /** ISO timestamps of the first and last event, UTC. */
  start: string;
  end: string;
  /** Seconds from the first to the last event. */
  durationSeconds: number;
  pageviews: number;
  events: number;
  /** Path of the first and last page view; "" when the session has none. */
  entryPath: string;
  exitPath: string;
  /** Referrer host of the first page view; "" when direct or the site itself. */
  source: string;
  /** UTM tags of the first page view; "" when not set. */
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  /** From the session's first event. */
  country: string;
  device: string;
  browser: string;
  os: string;
}

export interface SessionStats {
  /**
   * Sessions that have events in the range, newest first (then by visitor id). `offset` pages
   * through them; `visitorId` keeps one visitor's sessions (the session drawer).
   */
  sessions(siteId: string, range: DateRange, limit: number, offset: number, visitorId?: string): Promise<SessionRow[]>;
}

/** Visits from one AI assistant that started on one page. */
export interface AiReferralRow {
  /** The referrer host, an AI assistant's (see ai-sources.ts), e.g. "chatgpt.com". */
  host: string;
  /** Path of the visit's first page view: the page the assistant linked to. */
  path: string;
  /** Visits (visitor-days), the same unit as the Sources breakdown. */
  visitors: number;
  /** Distinct page views in those visits. */
  pageviews: number;
}

export interface AiReferralStats {
  /**
   * Visits whose first page view came from an AI assistant, by assistant host and landing page, ranked by visits,
   * then page views, then host and path. At most `limit` rows.
   */
  aiReferrals(siteId: string, range: DateRange, limit: number): Promise<AiReferralRow[]>;
}

/** Everything the dashboard reads. Both adapters implement all of it. */
export type AnalyticsStore = StatsSource & ReturningStats & AiReferralStats & EventStats & GoalStats & FunnelStats & EngagementStats & ActivityStats & VisitorStats & SessionStats & RevenueStats & PathStats & VitalsStats & ScrollStats & PageStats & ProblemStats;
