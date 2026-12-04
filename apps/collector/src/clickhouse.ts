import type { EventRow } from "./collect";

/** Row shape for the logbeam.events table (see db/clickhouse/001_events.sql), as JSONEachRow. Optional columns (device, browser, os) default to empty when a row omits them. */
export function toClickHouseRow(row: EventRow): Record<string, unknown> {
  return {
    ...row,
    // DateTime64(3) accepts "YYYY-MM-DD hh:mm:ss.mmm" in JSONEachRow.
    ts: row.ts.replace("T", " ").replace("Z", ""),
    props: JSON.stringify(row.props),
  };
}

export function toJsonEachRow(rows: EventRow[]): string {
  return rows.map((r) => JSON.stringify(toClickHouseRow(r))).join("\n");
}

export interface ClickHouseConfig {
  url: string;
  user: string;
  password: string;
}

/** Inserts rows over the ClickHouse HTTP interface. Throws on any non-2xx so the queue retries. */
export async function insertEvents(cfg: ClickHouseConfig, rows: EventRow[], fetchImpl: typeof fetch = fetch): Promise<void> {
  if (rows.length === 0) return;
  const q = encodeURIComponent("INSERT INTO logbeam.events FORMAT JSONEachRow");
  const res = await fetchImpl(`${cfg.url}/?query=${q}`, {
    method: "POST",
    headers: { authorization: `Basic ${btoa(`${cfg.user}:${cfg.password}`)}`, "content-type": "text/plain" },
    body: toJsonEachRow(rows),
  });
  if (!res.ok) throw new Error(`clickhouse insert failed: ${res.status}`);
}
