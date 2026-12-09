import type { ClickHouseClient } from "../clickhouse-client";
import { fromChTs } from "../realtime/clickhouse";
import { DAY } from "./assess";
import type { ActivitySource, SiteActivity } from "./types";

const chTs = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");
/** What counts as a visit, as on the dashboard and the install check: page views and custom events. */
const COUNTED = "type IN ('pageview', 'event')";

/**
 * ClickHouse reads for the health job. `recent` is one grouped pass over the window; the counts are narrow
 * primary-key ranges (ORDER BY site_id, ts) and only run for sites that have gone quiet.
 */
export class ClickHouseActivity implements ActivitySource {
  constructor(private readonly client: ClickHouseClient, private readonly table = "events") {}

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }

  async recent(since: Date, now: Date): Promise<SiteActivity[]> {
    const rows = await this.rows<{ site_id: string; first: string; last: string; n: string }>(
      `SELECT site_id, min(ts) AS first, max(ts) AS last, count() AS n FROM ${this.table}
       WHERE ts >= {since:DateTime64(3, 'UTC')} AND ts <= {now:DateTime64(3, 'UTC')} AND ${COUNTED}
       GROUP BY site_id`,
      { since: chTs(since), now: chTs(now) },
    );
    return rows.map((r) => ({ siteId: r.site_id, firstAt: new Date(fromChTs(r.first)), lastAt: new Date(fromChTs(r.last)), events: Number(r.n) }));
  }

  async count(siteId: string, start: Date, end: Date): Promise<number> {
    const [row] = await this.rows<{ n: string }>(
      `SELECT count() AS n FROM ${this.table}
       WHERE site_id = {site:String} AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')} AND ${COUNTED}`,
      { site: siteId, start: chTs(start), end: chTs(end) },
    );
    return Number(row?.n ?? 0);
  }

  async countSameHours(siteId: string, start: Date, end: Date, days: number): Promise<number> {
    const from = new Date(start.getTime() - days * DAY);
    // Milliseconds since `from` are never negative here, so the modulo picks the same clock hours on every day.
    const [row] = await this.rows<{ n: string }>(
      `SELECT count() AS n FROM ${this.table}
       WHERE site_id = {site:String} AND ts >= {from:DateTime64(3, 'UTC')} AND ts < {to:DateTime64(3, 'UTC')} AND ${COUNTED}
         AND (toUnixTimestamp64Milli(ts) - {fromMs:Int64}) % ${DAY} < {lenMs:Int64}`,
      { site: siteId, from: chTs(from), to: chTs(start), fromMs: from.getTime(), lenMs: end.getTime() - start.getTime() },
    );
    return Number(row?.n ?? 0);
  }
}

/** One stored event, as far as health needs it. */
export interface ActivityEvent {
  site_id: string;
  ts: string;
  type: string;
}

/** The same rules on an array of events, for tests and demo mode. */
export class MemoryActivity implements ActivitySource {
  constructor(private readonly events: () => readonly ActivityEvent[]) {}

  static of(events: readonly ActivityEvent[]): MemoryActivity {
    return new MemoryActivity(() => events);
  }

  private counted(siteId?: string) {
    return this.events()
      .filter((e) => (e.type === "pageview" || e.type === "event") && (siteId === undefined || e.site_id === siteId))
      .map((e) => ({ site: e.site_id, t: new Date(e.ts).getTime() }));
  }

  async recent(since: Date, now: Date): Promise<SiteActivity[]> {
    const bySite = new Map<string, { first: number; last: number; n: number }>();
    for (const e of this.counted()) {
      if (e.t < since.getTime() || e.t > now.getTime()) continue;
      const cur = bySite.get(e.site);
      bySite.set(e.site, { first: Math.min(cur?.first ?? e.t, e.t), last: Math.max(cur?.last ?? e.t, e.t), n: (cur?.n ?? 0) + 1 });
    }
    return [...bySite].map(([siteId, s]) => ({ siteId, firstAt: new Date(s.first), lastAt: new Date(s.last), events: s.n }));
  }

  async count(siteId: string, start: Date, end: Date): Promise<number> {
    return this.counted(siteId).filter((e) => e.t >= start.getTime() && e.t < end.getTime()).length;
  }

  async countSameHours(siteId: string, start: Date, end: Date, days: number): Promise<number> {
    const from = start.getTime() - days * DAY;
    const len = end.getTime() - start.getTime();
    return this.counted(siteId).filter((e) => e.t >= from && e.t < start.getTime() && (e.t - from) % DAY < len).length;
  }
}
