import type { DateRange } from "../range";
import type { Dimension } from "./dimensions";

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
  series: Point[];
  breakdowns: Partial<Record<Dimension, Row[]>>;
}

/** Read side of the analytics store. ClickHouse in production, memory in tests and demo mode. */
export interface StatsSource {
  summary(siteId: string, range: DateRange): Promise<Summary>;
  /** Buckets that have not started by `now` are left out. */
  series(siteId: string, range: DateRange, now?: Date): Promise<Point[]>;
  /** Top values of a dimension, ranked by visitors, then page views, then value. */
  breakdown(siteId: string, range: DateRange, dimension: Dimension, limit: number): Promise<Row[]>;
}
