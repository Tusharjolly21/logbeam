import { createClient, type ClickHouseClient } from "@clickhouse/client";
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
 * Deletes from the `events` table with `ALTER TABLE ... DELETE`, which ClickHouse applies in the
 * background as a mutation, so calls return before the rows are gone. The ClickHouse user needs the
 * ALTER DELETE grant on logbeam.events (the dashboard's queries are read-only; this client is not).
 */
export class ClickHouseEventPurger implements EventPurger {
  constructor(private readonly client: ClickHouseClient) {}

  static fromEnv(env: Record<string, string | undefined> = process.env): ClickHouseEventPurger {
    return new ClickHouseEventPurger(
      createClient({
        url: env.CLICKHOUSE_URL,
        username: env.CLICKHOUSE_USER ?? "default",
        password: env.CLICKHOUSE_PASSWORD ?? "",
        database: env.CLICKHOUSE_DATABASE ?? "logbeam",
        request_timeout: 60_000,
      }),
    );
  }

  async listSiteIds(): Promise<string[]> {
    const rows = await this.rows<{ site_id: string }>("SELECT DISTINCT site_id FROM events", {});
    return rows.map((r) => r.site_id);
  }

  async isBusy(): Promise<boolean> {
    const [row] = await this.rows<{ n: string | number }>(
      "SELECT count() AS n FROM system.mutations WHERE database = currentDatabase() AND table = 'events' AND is_done = 0",
      {},
    );
    return Number(row?.n ?? 0) > 0;
  }

  async deleteBefore(siteIds: readonly string[], before: Date): Promise<number> {
    let matched = 0;
    for (const ids of chunks(siteIds, BATCH)) {
      const params = { ids, before: ts(before) };
      const where = "site_id IN {ids:Array(String)} AND ts < {before:DateTime64(3, 'UTC')}";
      // Counting first is cheap on the (site_id, ts) key and avoids queueing a mutation that would change nothing.
      const [row] = await this.rows<{ n: string | number }>(`SELECT count() AS n FROM events WHERE ${where}`, params);
      const n = Number(row?.n ?? 0);
      if (n === 0) continue;
      await this.client.command({ query: `ALTER TABLE events DELETE WHERE ${where}`, query_params: params });
      matched += n;
    }
    return matched;
  }

  async deleteSites(siteIds: readonly string[]): Promise<void> {
    for (const ids of chunks(siteIds, BATCH)) {
      await this.client.command({ query: "ALTER TABLE events DELETE WHERE site_id IN {ids:Array(String)}", query_params: { ids } });
    }
  }

  private async rows<T>(query: string, query_params: Record<string, unknown>): Promise<T[]> {
    const rs = await this.client.query({ query, query_params, format: "JSONEachRow" });
    return rs.json<T>();
  }
}
