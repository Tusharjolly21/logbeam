import { createClient, type ClickHouseClient } from "@clickhouse/client";
import type { DateRange } from "../range";
import { fillCrawlerSeries } from "./series";
import { isPurpose, ROW_LIMIT, type CrawlerFilter, type CrawlerReport, type CrawlerStats, type Purpose } from "./types";

const ts = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

/**
 * Reads `crawler_requests` (db/clickhouse/002_crawler_requests.sql), written by services/crawlerd.
 * Requests are counted with uniqExact(event_id) because a retried batch repeats event ids; no FINAL.
 */
export class ClickHouseCrawlerStats implements CrawlerStats {
  constructor(private readonly client: ClickHouseClient) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env): ClickHouseCrawlerStats {
    return new ClickHouseCrawlerStats(
      createClient({
        url: env.CLICKHOUSE_URL,
        username: env.CLICKHOUSE_USER ?? "default",
        password: env.CLICKHOUSE_PASSWORD ?? "",
        database: env.CLICKHOUSE_DATABASE ?? "logbeam",
        request_timeout: 15_000,
        clickhouse_settings: { readonly: "1", max_execution_time: 15 },
      }),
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
      ...(filter.purpose ? { purpose: filter.purpose } : {}),
      ...(filter.provider ? { provider: filter.provider } : {}),
    });
    const bucket = range.interval === "hour" ? "toStartOfHour(ts)" : "toStartOfDay(ts)";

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
}
