import type { DateRange } from "../range";

/** Why a crawler fetches pages. Matches services/crawlerd (internal/crawlers). */
export const PURPOSES = ["fetch", "indexing", "training", "general"] as const;
export type Purpose = (typeof PURPOSES)[number];

export const PURPOSE_LABELS: Record<Purpose, string> = {
  fetch: "AI fetches",
  indexing: "Indexing",
  training: "Training",
  general: "General crawling",
};

export function isPurpose(value: unknown): value is Purpose {
  return typeof value === "string" && (PURPOSES as readonly string[]).includes(value);
}

export interface CrawlerFilter {
  /** Only this purpose; all when undefined. */
  purpose?: Purpose;
  /** Only this provider (for example "OpenAI"); all when undefined. */
  provider?: string;
}

/** One chart bucket: requests per purpose. Zero when nothing arrived. */
export interface CrawlerPoint {
  /** Bucket start, ISO string, UTC. */
  t: string;
  counts: Record<Purpose, number>;
}

export interface CrawlerRow {
  host: string;
  path: string;
  provider: string;
  crawler: string;
  purpose: Purpose;
  /** ISO timestamp of the latest request. */
  lastSeen: string;
  requests: number;
}

export interface CrawlerReport {
  /** Distinct requests in the range (retries counted once). */
  requests: number;
  /** The same count for the period just before, for the change figure. */
  previousRequests: number;
  /** Distinct pages (host and path) crawled. */
  pages: number;
  /** Distinct providers seen. */
  providers: number;
  /** Provider names seen in the range, most requests first, for the provider filter. */
  providerNames: string[];
  series: CrawlerPoint[];
  /** Busiest rows first. */
  rows: CrawlerRow[];
}

export const ROW_LIMIT = 100;

/** Requests to one page path by one provider for one purpose, whatever the host and crawler: the AI search report's read side. */
export interface CrawlerPageRow {
  path: string;
  provider: string;
  purpose: Purpose;
  requests: number;
}

/** Read side for the AI crawlers report. ClickHouse in production, memory in tests and demo mode. */
export interface CrawlerStats {
  report(siteId: string, range: DateRange, previous: DateRange, filter: CrawlerFilter, now?: Date): Promise<CrawlerReport>;
  /** Requests per path, provider and purpose, busiest first (then path, provider, purpose), at most `limit` rows. */
  pages(siteId: string, range: DateRange, limit: number): Promise<CrawlerPageRow[]>;
  /** Time of the newest crawler request ever reported for the site, or null if none was. Tells "not set up" from "quiet". */
  lastRequestAt(siteId: string): Promise<Date | null>;
}
