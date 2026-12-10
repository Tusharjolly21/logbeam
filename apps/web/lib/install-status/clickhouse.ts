import type { ClickHouseClient } from "../clickhouse-client";
import { fromChTs } from "../realtime/clickhouse";
import { signalCondition } from "./signals";
import type { EventPresenceSource, FeatureSignal } from "./types";

/**
 * Newest page view or custom event for one site. The events table is ORDER BY (site_id, ts, event_id),
 * so `ORDER BY ts DESC LIMIT 1` inside one site reads in key order and stops at the first row.
 * Same activity rule as realtime: 'identify' is bookkeeping, not a visit.
 */
export class ClickHouseEventPresence implements EventPresenceSource {
  constructor(private readonly client: ClickHouseClient, private readonly table = "events") {}

  lastEventAt(siteId: string): Promise<Date | null> {
    return this.boundary(siteId, "type IN ('pageview', 'event')");
  }

  /** Same shape of query; only asked when a report is empty, to tell "not set up" from "quiet". */
  lastSeen(siteId: string, signal: FeatureSignal): Promise<Date | null> {
    return this.boundary(siteId, signalCondition(signal));
  }

  firstEventAt(siteId: string): Promise<Date | null> {
    return this.boundary(siteId, "type IN ('pageview', 'event')", "ASC");
  }

  /** The newest (or, ASC, the oldest) matching event's time: one site, read in key order, stopping at the first row. */
  private async boundary(siteId: string, condition: string, order: "ASC" | "DESC" = "DESC"): Promise<Date | null> {
    const rs = await this.client.query({
      query: `SELECT ts FROM ${this.table}
              WHERE site_id = {site:String} AND ${condition}
              ORDER BY ts ${order} LIMIT 1`,
      query_params: { site: siteId },
      format: "JSONEachRow",
    });
    const [row] = await rs.json<{ ts: string }>();
    return row ? new Date(fromChTs(row.ts)) : null;
  }
}
