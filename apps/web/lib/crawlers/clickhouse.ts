import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import type { DateRange } from "../range";
import { fillCrawlerSeries } from "./series";
import { isPurpose, ROW_LIMIT, type CrawlerFilter, type CrawlerPageRow, type CrawlerReport, type CrawlerStats, type Purpose } from "./types";

const ts = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

/**
 * Reads `crawler_requests` (db/clickhouse/002_crawler_requests.sql), written by services/crawlerd.
 * Requests are counted with uniqExact(event_id) because a retried batch repeats event ids; no FINAL.
 */
export class ClickHouseCrawlerStats implements CrawlerStats {
  constructor(private readonly client: ClickHouseClient) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): ClickHouseCrawlerStats {
    return new ClickHouseCrawlerStats(
      clickHouseClient(env, { timeoutMs: 15_000, readonly: true }),
    );
  }

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async report(siteId: string, range: DateRange, previous: DateRange, filter: CrawlerFilter, now: Date = new Date()): Promise<CrawlerReport> {
    const where = (extra = "") =>
      `site_id = {site:String} AND ts >= {from:DateTime64(3, 'UTC')} AND ts < {to:DateTime64(3, 'UTC')}${filter.purpose ? " AND purpose = {purpose:String}" : ""}${filter.provider ? " AND provider = {provider:String}" : ""}${extra}`;
    const params = (r: DateRange) => ({
      site: siteId,
      from: ts(r.start),
      to: ts(r.end),
      tz: r.timeZone,
      ...(filter.purpose ? { purpose: filter.purpose } : {}),
      ...(filter.provider ? { provider: filter.provider } : {}),
    });
    const bucket = range.interval === "hour" ? "toStartOfHour(ts, {tz:String})" : "toStartOfDay(ts, {tz:String})";

    const [[totals], [before], seriesRows, rows, providerRows] = await Promise.all([
      this.rows<{ requests: string; pages: string; providers: string }>(
        `SELECT uniqExact(event_id) AS requests, uniqExact(host, path) AS pages, uniqExact(provider) AS providers FROM crawler_requests WHERE ${where()}`,
        params(range),
      ),
      this.rows<{ requests: string }>(`SELECT uniqExact(event_id) AS requests FROM crawler_requests WHERE ${where()}`, params(previous)),
      this.rows<{ t: string; purpose: string; requests: string }>(
        `SELECT formatDateTime(${bucket}, '%Y-%m-%dT%H:%i:%SZ', 'UTC') AS t, purpose, uniqExact(event_id) AS requests
         FROM crawler_requests WHERE ${where()} GROUP BY t, purpose`,
        params(range),
      ),
      this.rows<{ host: string; path: string; provider: string; crawler: string; purpose: string; last_seen_ms: string; requests: string }>(
        `SELECT host, path, provider, crawler, purpose,
                toUnixTimestamp64Milli(max(ts)) AS last_seen_ms,
                uniqExact(event_id) AS requests
         FROM crawler_requests WHERE ${where()}
         GROUP BY host, path, provider, crawler, purpose
         ORDER BY requests DESC, host, path, crawler
         LIMIT ${ROW_LIMIT}`,
        params(range),
      ),
      // The provider list ignores the provider filter itself, so the picker keeps showing every provider.
      this.rows<{ provider: string }>(
        `SELECT provider FROM crawler_requests
         WHERE site_id = {site:String} AND ts >= {from:DateTime64(3, 'UTC')} AND ts < {to:DateTime64(3, 'UTC')}${filter.purpose ? " AND purpose = {purpose:String}" : ""}
         GROUP BY provider ORDER BY uniqExact(event_id) DESC, provider`,
        { site: siteId, from: ts(range.start), to: ts(range.end), ...(filter.purpose ? { purpose: filter.purpose } : {}) },
      ),
    ]);

    return {
      requests: Number(totals?.requests ?? 0),
      previousRequests: Number(before?.requests ?? 0),
      pages: Number(totals?.pages ?? 0),
      providers: Number(totals?.providers ?? 0),
      providerNames: providerRows.map((r) => r.provider),
      series: fillCrawlerSeries(range, seriesRows.map((r) => ({ t: r.t, purpose: r.purpose, requests: Number(r.requests) })), now),
      rows: rows
        .filter((r) => isPurpose(r.purpose))
        .map((r) => ({ host: r.host, path: r.path, provider: r.provider, crawler: r.crawler, purpose: r.purpose as Purpose, lastSeen: new Date(Number(r.last_seen_ms)).toISOString(), requests: Number(r.requests) })),
    };
  }

  async lastRequestAt(siteId: string): Promise<Date | null> {
    // ORDER BY (site_id, ts, event_id): reads one site in key order and stops at the first row.
    const [row] = await this.rows<{ ts_ms: string }>(
      `SELECT toUnixTimestamp64Milli(ts) AS ts_ms FROM crawler_requests WHERE site_id = {site:String} ORDER BY ts DESC LIMIT 1`,
      { site: siteId },
    );
    return row ? new Date(Number(row.ts_ms)) : null;
  }

  async pages(siteId: string, range: DateRange, limit: number): Promise<CrawlerPageRow[]> {
    // Ordered like MemoryCrawlerStats: plain byte order on strings, so both agree on ties.
    const rows = await this.rows<{ path: string; provider: string; purpose: string; requests: string }>(
      `SELECT path, provider, purpose, uniqExact(event_id) AS requests
       FROM crawler_requests
       WHERE site_id = {site:String} AND ts >= {from:DateTime64(3, 'UTC')} AND ts < {to:DateTime64(3, 'UTC')}
       GROUP BY path, provider, purpose
       ORDER BY requests DESC, path, provider, purpose
       LIMIT {limit:UInt32}`,
      { site: siteId, from: ts(range.start), to: ts(range.end), limit },
    );
    return rows.filter((r) => isPurpose(r.purpose)).map((r) => ({ path: r.path, provider: r.provider, purpose: r.purpose as Purpose, requests: Number(r.requests) }));
  }
}
