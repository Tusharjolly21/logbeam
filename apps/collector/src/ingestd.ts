import type { EventRow } from "./collect";
import { InsertError } from "./clickhouse";

export interface IngestdConfig {
  /** Base URL of services/ingestd, e.g. http://ingestd:8790. */
  url: string;
  /** The INGESTD_TOKEN ingestd was started with. */
  token: string;
}

/** Status ingestd's verdicts map to: `reject` behaves like ClickHouse refusing rows, so the write buffer narrows them down. */
const REJECTED = 422;

/**
 * Writes rows through ingestd (POST /v1/batches) instead of straight into ClickHouse, so a self-hosted
 * collector runs the same ingestion pipeline as the cloud. Throws an InsertError the write buffer understands:
 * retryable when ingestd or ClickHouse is unreachable, `rejected` when ingestd refuses the rows.
 */
export function ingestdInsert(cfg: IngestdConfig, fetchImpl: typeof fetch = fetch): (rows: EventRow[]) => Promise<void> {
  const endpoint = `${cfg.url.replace(/\/+$/, "")}/v1/batches`;
  return async (rows) => {
    if (rows.length === 0) return;
    let res: Response;
    try {
      res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { authorization: `Bearer ${cfg.token}`, "content-type": "application/json" },
        body: JSON.stringify({ messages: [{ id: "buffer", rows }] }),
      });
    } catch (err) {
      throw new InsertError(`ingestd unreachable: ${err instanceof Error ? err.message : String(err)}`, null);
    }
    // 401 means a wrong token: retryable, so nothing is dropped while the setting is fixed.
    if (!res.ok) throw new InsertError(`ingestd answered ${res.status}`, res.status === 401 ? 401 : null);
    const body = (await res.json().catch(() => null)) as { results?: { status?: string; error?: string }[] } | null;
    const verdict = body?.results?.[0];
    if (verdict?.status === "ok") return;
    if (verdict?.status === "reject") throw new InsertError(`ingestd rejected the rows: ${verdict.error ?? "no reason"}`, REJECTED);
    throw new InsertError(`ingestd could not store the rows: ${verdict?.error ?? "no verdict"}`, null);
  };
}
