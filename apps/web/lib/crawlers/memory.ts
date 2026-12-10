import type { DateRange } from "../range";
import { fillCrawlerSeries } from "./series";
import { bucketStart } from "../timezone";
import { ROW_LIMIT, type CrawlerFilter, type CrawlerPageRow, type CrawlerReport, type CrawlerRow, type CrawlerStats, type Purpose } from "./types";

/** One stored crawler request, as in the crawler_requests table. */
export interface CrawlerEvent {
  eventId: string;
  siteId: string;
  /** ISO timestamp, UTC. */
  ts: string;
  host: string;
  path: string;
  provider: string;
  crawler: string;
  purpose: Purpose;
}

/** Same rules as ClickHouseCrawlerStats, over an in-memory list. For tests and demo mode. */
export class MemoryCrawlerStats implements CrawlerStats {
  constructor(private readonly events: readonly CrawlerEvent[]) {}

  private select(siteId: string, range: DateRange, filter: CrawlerFilter, withProvider = true): CrawlerEvent[] {
    const seen = new Set<string>();
    return this.events.filter((e) => {
      const t = Date.parse(e.ts);
      if (e.siteId !== siteId || t < range.start.getTime() || t >= range.end.getTime()) return false;
      if (filter.purpose && e.purpose !== filter.purpose) return false;
      if (withProvider && filter.provider && e.provider !== filter.provider) return false;
      if (seen.has(e.eventId)) return false; // a retried batch repeats ids: count once
      seen.add(e.eventId);
      return true;
    });
  }

  async report(siteId: string, range: DateRange, previous: DateRange, filter: CrawlerFilter, now: Date = new Date()): Promise<CrawlerReport> {
    const inRange = this.select(siteId, range, filter);
    const groups = new Map<string, CrawlerRow>();
    for (const e of inRange) {
      const key = [e.host, e.path, e.provider, e.crawler, e.purpose].join("\u0000");
      const g = groups.get(key);
      if (g) {
        g.requests += 1;
        if (e.ts > g.lastSeen) g.lastSeen = e.ts;
      } else {
        groups.set(key, { host: e.host, path: e.path, provider: e.provider, crawler: e.crawler, purpose: e.purpose, lastSeen: e.ts, requests: 1 });
      }
    }
    const rows = [...groups.values()]
      .sort((a, b) => b.requests - a.requests || a.host.localeCompare(b.host) || a.path.localeCompare(b.path) || a.crawler.localeCompare(b.crawler))
      .slice(0, ROW_LIMIT);

    const perProvider = new Map<string, number>();
    for (const e of this.select(siteId, range, filter, false)) perProvider.set(e.provider, (perProvider.get(e.provider) ?? 0) + 1);

    const buckets = new Map<string, { t: string; purpose: string; requests: number }>();
    for (const e of inRange) {
      const start = new Date(bucketStart(new Date(e.ts).getTime(), range.interval, range.timeZone));
      const k = `${start.toISOString()}|${e.purpose}`;
      const b = buckets.get(k);
      if (b) b.requests += 1;
      else buckets.set(k, { t: start.toISOString(), purpose: e.purpose, requests: 1 });
    }

    return {
      requests: inRange.length,
      previousRequests: this.select(siteId, previous, filter).length,
      pages: new Set(inRange.map((e) => `${e.host}${e.path}`)).size,
      providers: new Set(inRange.map((e) => e.provider)).size,
      providerNames: [...perProvider].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name),
      series: fillCrawlerSeries(range, [...buckets.values()], now),
      rows,
    };
  }

  async lastRequestAt(siteId: string): Promise<Date | null> {
    let latest: number | null = null;
    for (const e of this.events) {
      if (e.siteId !== siteId) continue;
      const t = Date.parse(e.ts);
      if (latest === null || t > latest) latest = t;
    }
    return latest === null ? null : new Date(latest);
  }

  async pages(siteId: string, range: DateRange, limit: number): Promise<CrawlerPageRow[]> {
    const groups = new Map<string, CrawlerPageRow>();
    for (const e of this.select(siteId, range, {})) {
      const key = [e.path, e.provider, e.purpose].join("\u0000");
      const g = groups.get(key);
      if (g) g.requests += 1;
      else groups.set(key, { path: e.path, provider: e.provider, purpose: e.purpose, requests: 1 });
    }
    const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
    return [...groups.values()].sort((a, b) => b.requests - a.requests || cmp(a.path, b.path) || cmp(a.provider, b.provider) || cmp(a.purpose, b.purpose)).slice(0, limit);
  }
}
