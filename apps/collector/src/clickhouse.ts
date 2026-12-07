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

/**
 * Every request inserts a handful of rows, and ClickHouse makes a new part per plain INSERT, so at real traffic it
 * would fall behind merging ("too many parts"). Async inserts let the server buffer and write them in batches;
 * waiting for the flush keeps the meaning of a 2xx: the rows are stored. Duplicates from retries are harmless:
 * reports count uniqExact(event_id).
 */
const INSERT_SETTINGS = { async_insert: "1", wait_for_async_insert: "1" } as const;

/** Inserts rows over the ClickHouse HTTP interface. Throws on any non-2xx so the queue retries. */
export async function insertEvents(cfg: ClickHouseConfig, rows: EventRow[], fetchImpl: typeof fetch = fetch): Promise<void> {
  if (rows.length === 0) return;
  const qs = new URLSearchParams({ query: "INSERT INTO logbeam.events FORMAT JSONEachRow", ...INSERT_SETTINGS });
  const res = await fetchImpl(`${cfg.url}/?${qs}`, {
    method: "POST",
    headers: { authorization: `Basic ${btoa(`${cfg.user}:${cfg.password}`)}`, "content-type": "text/plain" },
    body: toJsonEachRow(rows),
  });
  if (!res.ok) throw new Error(`clickhouse insert failed: ${res.status}`);
}

/**
 * Runs a read query with server-side parameters ({name:Type} in the SQL, sent as param_name) and
 * returns rows. Matches billing's ClickHouseQuery. Arrays are sent in ClickHouse literal syntax.
 */
export function createClickHouseQuery(cfg: ClickHouseConfig & { database?: string }, fetchImpl: typeof fetch = fetch) {
  return async (query: string, params: Record<string, unknown>): Promise<Record<string, unknown>[]> => {
    const qs = new URLSearchParams({ database: cfg.database ?? "logbeam", readonly: "1", default_format: "JSONEachRow" });
    for (const [k, v] of Object.entries(params)) qs.set(`param_${k}`, toParam(v));
    const res = await fetchImpl(`${cfg.url}/?${qs}`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(`${cfg.user}:${cfg.password}`)}`, "content-type": "text/plain" },
      body: query,
    });
    if (!res.ok) throw new Error(`clickhouse query failed: ${res.status}`);
    const text = await res.text();
    return text
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Record<string, unknown>);
  };
}

function toParam(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map((x) => `'${String(x).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`).join(",")}]`;
  return String(v);
}
