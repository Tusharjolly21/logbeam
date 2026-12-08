import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import type { EventPurger } from "./types";

/** Bounds the IN list of one mutation; a handful of mutations a day is fine, thousands are not. */
const BATCH = 500;

const ts = (d: Date) => d.toISOString().replace("T", " ").replace("Z", "");

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Deletes from the `events` table, from `imported_daily` (daily totals imported from other tools), and from
 * the people tables `person_aliases` and `person_properties` (identify links and traits, 005_persons.sql),
 * with `ALTER TABLE ... DELETE`, which ClickHouse applies in the background as a mutation, so calls return
 * before the rows are gone. The ClickHouse user needs the ALTER DELETE grant on those four tables (the
 * dashboard's queries are read-only; this client is not).
 *
 * People age out like events: a device link goes once its last signed-in event is older than the retention
 * period, and a trait once the identify that last set it is.
 */
export class ClickHouseEventPurger implements EventPurger {
  constructor(private readonly client: ClickHouseClient) {}

  static fromEnv(env: Record<string, string | undefined> = process.env): ClickHouseEventPurger {
    return new ClickHouseEventPurger(
      clickHouseClient(env, { timeoutMs: 60_000, readonly: false }),
    );
  }

  async listSiteIds(): Promise<string[]> {
    const rows = await this.rows<{ site_id: string }>("SELECT DISTINCT site_id FROM (SELECT site_id FROM events UNION ALL SELECT site_id FROM imported_daily)", {});
    return rows.map((r) => r.site_id);
  }

  async isBusy(): Promise<boolean> {
    const [row] = await this.rows<{ n: string | number }>(
      "SELECT count() AS n FROM system.mutations WHERE database = currentDatabase() AND table IN ('events', 'imported_daily', 'person_aliases', 'person_properties') AND is_done = 0",
      {},
    );
    return Number(row?.n ?? 0) > 0;
  }

  async deleteBefore(siteIds: readonly string[], before: Date): Promise<number> {
    let matched = 0;
    for (const ids of chunks(siteIds, BATCH)) {
      const params = { ids, before: ts(before) };
      // Imported days are whole days: one is kept while any part of it is inside the retention period.
      for (const [table, where] of [
        ["events", "site_id IN {ids:Array(String)} AND ts < {before:DateTime64(3, 'UTC')}"],
        ["imported_daily", "site_id IN {ids:Array(String)} AND date < toDate({before:DateTime64(3, 'UTC')})"],
        ["person_aliases", "site_id IN {ids:Array(String)} AND last_seen < {before:DateTime64(3, 'UTC')}"],
        ["person_properties", "site_id IN {ids:Array(String)} AND ts < {before:DateTime64(3, 'UTC')}"],
      ] as const) {
        // Counting first is cheap on the sorting key and avoids queueing a mutation that would change nothing.
        const [row] = await this.rows<{ n: string | number }>(`SELECT count() AS n FROM ${table} WHERE ${where}`, params);
        const n = Number(row?.n ?? 0);
        if (n === 0) continue;
        await this.client.command({ query: `ALTER TABLE ${table} DELETE WHERE ${where}`, query_params: params });
        matched += n;
      }
    }
    return matched;
  }

  async deleteSites(siteIds: readonly string[]): Promise<void> {
    for (const ids of chunks(siteIds, BATCH)) {
      for (const table of ["events", "imported_daily", "person_aliases", "person_properties"]) {
        await this.client.command({ query: `ALTER TABLE ${table} DELETE WHERE site_id IN {ids:Array(String)}`, query_params: { ids } });
      }
    }
  }

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }
}
