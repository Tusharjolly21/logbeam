import type { ClickHouseClient } from "../clickhouse-client";
import { sourceOf } from "../stats/source";
import {
  DEFAULT_FEED_LIMIT,
  COUNTRY_LIMIT,
  DEFAULT_PAGE_LIMIT,
  MAX_FEED_LIMIT,
  type LiveEvent,
  type LiveEventType,
  type RealtimeOptions,
  type RealtimeSnapshot,
  type RealtimeSource,
} from "./types";
import { clampLimit, fillMinutes, realtimeWindow, visitorLabel } from "./window";

/**
 * Realtime queries on the `events` table (ORDER BY (site_id, ts, event_id)), so every query is a
 * narrow primary-key range: one site, the last few minutes.
 *
 * Rules, matching MemoryRealtime:
 * - Only type 'pageview' and 'event' count as activity ('identify' is bookkeeping).
 * - Duplicates of one event_id (retried batches) are counted once, without FINAL.
 * - "Active" means at least one pageview or event in the last ACTIVE_WINDOW_MINUTES.
 * - A visitor's current page is the path of their latest page view in that window.
 */

const chTs = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");
/** DateTime64(3, 'UTC') comes back as "YYYY-MM-DD hh:mm:ss.mmm". */
export const fromChTs = (s: string) => new Date(`${s.replace(" ", "T")}Z`).toISOString();

const LIVE = `site_id = {site:String} AND ts >= {since:DateTime64(3, 'UTC')} AND ts <= {now:DateTime64(3, 'UTC')} AND type IN ('pageview', 'event')`;

interface FeedRow {
  event_id: string;
  ts: string;
  type: LiveEventType;
  name: string;
  host: string;
  path: string;
  referrer: string;
  country: string;
  device: string;
  browser: string;
  visitor_id: string;
}

export class ClickHouseRealtime implements RealtimeSource {
  constructor(private readonly client: ClickHouseClient, private readonly table = "events") {}

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async snapshot(siteId: string, now: Date, options: RealtimeOptions = {}): Promise<RealtimeSnapshot> {
    const pageLimit = clampLimit(options.pageLimit, DEFAULT_PAGE_LIMIT, 50);
    const feedLimit = clampLimit(options.feedLimit, DEFAULT_FEED_LIMIT, MAX_FEED_LIMIT);
    const win = realtimeWindow(now);
    const active = { site: siteId, since: chTs(win.activeSince), now: chTs(now) };
    const history = { site: siteId, since: chTs(win.historySince), now: chTs(now) };

    const [totals, pages, countries, minutes, feed] = await Promise.all([
      this.rows<{ visitors: string; pageviews: string }>(
        `SELECT uniqExact(visitor_id) AS visitors, uniqExactIf(event_id, type = 'pageview') AS pageviews
         FROM ${this.table} WHERE ${LIVE}`,
        active,
      ),
      this.rows<{ path: string; visitors: string }>(
        `SELECT path, count() AS visitors FROM (
           SELECT visitor_id, argMax(path, ts) AS path
           FROM ${this.table} WHERE ${LIVE} AND type = 'pageview'
           GROUP BY visitor_id
         )
         GROUP BY path ORDER BY visitors DESC, path ASC
         LIMIT {limit:UInt32}`,
        { ...active, limit: pageLimit },
      ),
      this.rows<{ country: string; visitors: string }>(
        `SELECT country, count() AS visitors FROM (
           SELECT visitor_id, argMax(country, ts) AS country
           FROM ${this.table} WHERE ${LIVE}
           GROUP BY visitor_id
         )
         WHERE country != ''
         GROUP BY country ORDER BY visitors DESC, country ASC
         LIMIT {limit:UInt32}`,
        { ...active, limit: COUNTRY_LIMIT },
      ),
      this.rows<{ t: string; visitors: string; pageviews: string }>(
        `SELECT formatDateTime(toStartOfMinute(ts), '%Y-%m-%dT%H:%i:00Z', 'UTC') AS t,
                uniqExact(visitor_id) AS visitors,
                uniqExactIf(event_id, type = 'pageview') AS pageviews
         FROM ${this.table} WHERE ${LIVE}
         GROUP BY t ORDER BY t`,
        history,
      ),
      this.rows<FeedRow>(
        `SELECT event_id, ts, type, name, host, path, referrer, country, device, browser, visitor_id
         FROM ${this.table} WHERE ${LIVE}
         ORDER BY ts DESC, event_id DESC
         LIMIT 1 BY event_id
         LIMIT {limit:UInt32}`,
        { ...history, limit: feedLimit },
      ),
    ]);

    return {
      now: now.toISOString(),
      windowMinutes: Math.round((now.getTime() - win.activeSince.getTime()) / 60_000),
      visitors: Number(totals[0]?.visitors ?? 0),
      pageviews: Number(totals[0]?.pageviews ?? 0),
      pages: pages.map((r) => ({ path: r.path, visitors: Number(r.visitors) })),
      countries: countries.map((r) => ({ country: r.country, visitors: Number(r.visitors) })),
      minutes: fillMinutes(now, minutes.map((r) => ({ t: r.t, visitors: Number(r.visitors), pageviews: Number(r.pageviews) }))),
      feed: feed.map(toLiveEvent),
    };
  }
}

function toLiveEvent(r: FeedRow): LiveEvent {
  return {
    id: r.event_id,
    ts: fromChTs(r.ts),
    type: r.type,
    name: r.type === "event" ? r.name : "",
    path: r.path,
    referrer: sourceOf(r.referrer, r.host),
    country: r.country,
    device: r.device,
    browser: r.browser,
    visitor: visitorLabel(r.visitor_id),
    visitorId: r.visitor_id,
  };
}
