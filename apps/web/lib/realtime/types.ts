/** How far back "on your site right now" looks. Same window as the spec (visitors active in the last 5 minutes). */
export const ACTIVE_WINDOW_MINUTES = 5;
/** Length of the per-minute activity strip and the oldest event the live feed shows. */
export const HISTORY_MINUTES = 30;

export type LiveEventType = "pageview" | "event";

/** One row of the live feed. Times are ISO strings in UTC. */
export interface LiveEvent {
  id: string;
  ts: string;
  type: LiveEventType;
  /** Custom event name; empty for page views. */
  name: string;
  path: string;
  /** Referrer host; "" for direct or internal navigation. */
  referrer: string;
  country: string;
  device: string;
  browser: string;
  /** Friendly stable name for the visitor, like "Teal Fox" (from the hashed visitor id). */
  visitor: string;
  /** The hashed visitor id, for links to the visitor's timeline. */
  visitorId: string;
  /** Signed-in person behind the visitor, when the site identifies its users. */
  person?: { id: string; name: string };
  /** Visits (sessions) by this visitor over the last 30 days, this one included, when known. */
  visits?: number;
}

/** The extra detail a feed event can carry about its visitor. */
export type VisitorContext = Pick<LiveEvent, "person" | "visits">;

export interface ActivePage {
  path: string;
  /** Visitors whose most recent page view in the window was this path. */
  visitors: number;
}

export interface ActiveCountry {
  /** ISO 3166-1 alpha-2, upper case. */
  country: string;
  /** Visitors active in the window whose most recent event came from this country. */
  visitors: number;
}

export interface MinuteBucket {
  /** Minute start, ISO string. */
  t: string;
  visitors: number;
  pageviews: number;
}

export interface RealtimeSnapshot {
  /** Server time the snapshot was taken at, ISO string. */
  now: string;
  windowMinutes: number;
  /** Distinct visitors with a page view or custom event in the window. */
  visitors: number;
  /** Distinct page views in the window. */
  pageviews: number;
  /** Where active visitors are now, by their latest page view. */
  pages: ActivePage[];
  /** Where active visitors are, by the country of their latest event; unknown countries left out. */
  countries: ActiveCountry[];
  /** Oldest first, one entry per minute, HISTORY_MINUTES long, ending with the current minute. */
  minutes: MinuteBucket[];
  /** Newest first. */
  feed: LiveEvent[];
}

export interface RealtimeOptions {
  pageLimit?: number;
  feedLimit?: number;
}

/** Read side for the realtime view. ClickHouse in production, memory in tests and demo mode. */
export interface RealtimeSource {
  snapshot(siteId: string, now: Date, options?: RealtimeOptions): Promise<RealtimeSnapshot>;
}

export const DEFAULT_PAGE_LIMIT = 8;
/** Countries the realtime globe shows at most. Enough for every pin anyone can tell apart. */
export const COUNTRY_LIMIT = 50;
export const DEFAULT_FEED_LIMIT = 50;
/** Upper bound for feedLimit so a client cannot ask for an unbounded scan. */
export const MAX_FEED_LIMIT = 200;
