import { checkKey, dayKey, objectUrl } from "./destination";
import type { Destination } from "./types";

/** A ClickHouse string literal. Every value passed here was already checked against a strict character set. */
export const literal = (v: string) => `'${v.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;

/** The columns written, in order: every stored column except the site id and import id. */
export const EXPORT_COLUMNS =
  "event_id, ts, type, name, host, path, referrer, utm, country, device, browser, os, visitor_id, session_id, user_id, props";

function s3(d: Destination, secret: string, key: string): string {
  const format = key.endsWith(".parquet") ? "Parquet" : "JSONEachRow";
  return `s3(${literal(objectUrl(d, key))}, ${literal(d.accessKeyId)}, ${literal(secret)}, ${literal(format)})`;
}

/** Run every statement here with these settings: writing a file again replaces it, so a day can be redone safely. */
export const WRITE_SETTINGS = { s3_truncate_on_insert: 1 } as const;

/**
 * Writes one site's events of one UTC day to its file (run with WRITE_SETTINGS). Retried events are written once. The site and day are bound as query
 * parameters {site}, {start}, {end}; the s3() address and keys are literals (table function arguments).
 */
export function dayExportSql(d: Destination, secret: string, siteId: string, day: string, table = "events"): string {
  return `INSERT INTO FUNCTION ${s3(d, secret, dayKey(d, siteId, day))}
SELECT ${EXPORT_COLUMNS}
FROM ${table}
WHERE site_id = {site:String} AND ts >= {start:DateTime64(3, 'UTC')} AND ts < {end:DateTime64(3, 'UTC')}
ORDER BY ts ASC, event_id ASC
LIMIT 1 BY event_id`;
}

/** Writes one tiny row to prove the keys can write to the bucket. */
export function checkSql(d: Destination, secret: string): string {
  return `INSERT INTO FUNCTION ${s3(d, secret, checkKey(d))}
SELECT 'logbeam' AS source, now64(3, 'UTC') AS checked_at`;
}

/** UTC bounds of a YYYY-MM-DD day, as ClickHouse DateTime64 text. */
export function dayBounds(day: string): { start: string; end: string } {
  const start = new Date(`${day}T00:00:00.000Z`);
  const end = new Date(start.getTime() + 86_400_000);
  const ch = (x: Date) => x.toISOString().replace("T", " ").replace("Z", "");
  return { start: ch(start), end: ch(end) };
}
