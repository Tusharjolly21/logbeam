import { ADDON_TYPES } from "@logbeam/shared";
import type { ClickHouseClient } from "../clickhouse-client";

/** One site's counted traffic in a period. */
export interface SiteTraffic {
  siteId: string;
  /** Billable events: page views, custom events and identifies (not the add-ons' measurements). */
  events: number;
  visitors: number;
  lastEventAt: Date | null;
}

/** Billable events on one UTC day, every site together. */
export interface DayTraffic {
  day: string;
  events: number;
}

/** What the admin area reads from the analytics store. Read-only. */
export interface AdminTraffic {
  bySite(from: Date, to: Date): Promise<SiteTraffic[]>;
  byDay(from: Date, to: Date): Promise<DayTraffic[]>;
}

const BILLABLE = `type NOT IN (${ADDON_TYPES.map((t) => `'${t}'`).join(", ")})`;
const ts = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

/** Every site at once, so the busiest come first. Uses the (site_id, ts) key per site; fine at today's volume. */
export const BY_SITE_SQL = `SELECT site_id, uniqExact(event_id) AS events, uniq(visitor_id) AS visitors, max(ts) AS last
FROM events WHERE ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')} AND ${BILLABLE}
GROUP BY site_id ORDER BY events DESC LIMIT 1000`;

export const BY_DAY_SQL = `SELECT toString(toDate(ts, 'UTC')) AS day, count() AS events
FROM events WHERE ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')} AND ${BILLABLE}
GROUP BY day ORDER BY day`;

export class ClickHouseAdminTraffic implements AdminTraffic {
  constructor(private readonly client: ClickHouseClient) {}

  private async rows(query: string, from: Date, to: Date): Promise<Record<string, string>[]> {
    const rs = await this.client.query({ query, query_params: { start: ts(from), end: ts(to) }, format: "JSONEachRow" });
    return rs.json<Record<string, string>>();
  }

  async bySite(from: Date, to: Date): Promise<SiteTraffic[]> {
    return (await this.rows(BY_SITE_SQL, from, to)).map((r) => ({
      siteId: String(r.site_id),
      events: Number(r.events),
      visitors: Number(r.visitors),
      lastEventAt: r.last ? new Date(`${String(r.last).replace(" ", "T")}Z`) : null,
    }));
  }

  async byDay(from: Date, to: Date): Promise<DayTraffic[]> {
    return (await this.rows(BY_DAY_SQL, from, to)).map((r) => ({ day: String(r.day), events: Number(r.events) }));
  }
}
