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

/**
 * A failed insert. `rejected` means ClickHouse answered and refused the rows themselves (a 4xx other than
 * auth or rate limits): sending the same rows again will fail again, so a batch writer should split the
 * batch to find the bad rows. Anything else (network errors, 5xx, 401/403/429) is worth retrying as is.
 */
export class InsertError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "InsertError";
  }

  get rejected(): boolean {
    return this.status !== null && this.status >= 400 && this.status < 500 && ![401, 403, 408, 429].includes(this.status);
  }
}

/** Inserts rows over the ClickHouse HTTP interface. Throws an InsertError on a network error or any non-2xx. */
export async function insertEvents(cfg: ClickHouseConfig, rows: EventRow[], fetchImpl: typeof fetch = fetch): Promise<void> {
  if (rows.length === 0) return;
  const qs = new URLSearchParams({ query: "INSERT INTO logbeam.events FORMAT JSONEachRow", ...INSERT_SETTINGS });
  let res: Response;
  try {
    res = await fetchImpl(`${cfg.url}/?${qs}`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(`${cfg.user}:${cfg.password}`)}`, "content-type": "text/plain" },
      body: toJsonEachRow(rows),
    });
  } catch (err) {
    throw new InsertError(`clickhouse insert failed: ${err instanceof Error ? err.message : String(err)}`, null);
  }
  if (!res.ok) {
    // The first line of ClickHouse's error names the problem (for example a bad column value) without echoing rows.
    const detail = (await res.text().catch(() => "")).split("\n", 1)[0]!.slice(0, 300);
    throw new InsertError(`clickhouse insert failed: ${res.status}${detail ? ` ${detail}` : ""}`, res.status);
  }
}
