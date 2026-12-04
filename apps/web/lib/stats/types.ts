import type { DateRange } from "../range";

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
  /** Page path, or referrer host ("" means direct / none). */
  key: string;
  pageviews: number;
  visitors: number;
}

export interface Overview {
  summary: Summary;
  previous: Summary;
  series: Point[];
  topPages: Row[];
  topReferrers: Row[];
}

/** Read side of the analytics store. ClickHouse in production, memory in tests and demo mode. */
export interface StatsSource {
  summary(siteId: string, range: DateRange): Promise<Summary>;
  /** Buckets that have not started by `now` are left out. */
  series(siteId: string, range: DateRange, now?: Date): Promise<Point[]>;
  topPages(siteId: string, range: DateRange, limit: number): Promise<Row[]>;
  topReferrers(siteId: string, range: DateRange, limit: number): Promise<Row[]>;
}
