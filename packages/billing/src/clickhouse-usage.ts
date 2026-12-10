import { ADDON_TYPES } from "@logbeam/shared";
import type { UsageSource } from "./ports";

/** Runs a parameterized ClickHouse query and returns rows. Matches @clickhouse/client's query + json() in a few lines. */
export type ClickHouseQuery = (query: string, params: Record<string, unknown>) => Promise<Record<string, unknown>[]>;

const ts = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

/**
 * Billable events = accepted page views, custom events and identifies, pooled over the workspace's sites.
 * The add-ons' measurements (ADDON_TYPES: web vitals, scroll depth, site problems) are free: they measure the
 * site, not its traffic.
 * uniqExact(event_id) makes retried batches free (they keep their event_id) without FINAL.
 * Uses the (site_id, ts) primary key. Replace with a daily rollup when volumes need it.
 */
export const USAGE_SQL = `SELECT uniqExact(event_id) AS events FROM events
WHERE site_id IN {sites:Array(String)} AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')} AND type NOT IN (${ADDON_TYPES.map((t) => `'${t}'`).join(", ")})`;

export function createClickHouseUsage(deps: {
  query: ClickHouseQuery;
  /** Site ids owned by the workspace, from the app database. */
  sitesOf(workspaceId: string): Promise<string[]>;
}): UsageSource {
  return {
    async countEvents(workspaceId, from, to) {
      const sites = await deps.sitesOf(workspaceId);
      if (sites.length === 0) return 0;
      const rows = await deps.query(USAGE_SQL, { sites, start: ts(from), end: ts(to) });
      // ClickHouse returns UInt64 as a string in JSON formats.
      const n = Number(rows[0]?.events ?? 0);
      if (!Number.isFinite(n)) throw new Error("clickhouse usage query returned a non-numeric count");
      return n;
    },
  };
}
