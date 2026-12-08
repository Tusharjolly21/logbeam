import { clickHouseClient, type ClickHouseClient } from "../clickhouse-client";
import { checkSql, dayBounds, dayExportSql, WRITE_SETTINGS } from "./sql";
import type { Destination } from "./types";

/** Writes files to a destination. `secret` is the opened secret access key. */
export interface FileWriter {
  writeDay(d: Destination, secret: string, siteId: string, day: string): Promise<void>;
  check(d: Destination, secret: string): Promise<void>;
}

/**
 * ClickHouse writes the files itself (s3() table function), so events never pass through LogBeam's servers.
 * The ClickHouse user needs the S3 grant and must not be read-only; ClickHouse masks the keys in its query log.
 */
export class ClickHouseFileWriter implements FileWriter {
  constructor(private readonly client: ClickHouseClient, private readonly table = "events") {}

  static fromEnv(env: Record<string, string | undefined> = process.env): ClickHouseFileWriter {
    return new ClickHouseFileWriter(clickHouseClient(env, { timeoutMs: 120_000, readonly: false }));
  }

  async writeDay(d: Destination, secret: string, siteId: string, day: string): Promise<void> {
    await this.client.command({ query: dayExportSql(d, secret, siteId, day, this.table), query_params: { site: siteId, ...dayBounds(day) }, clickhouse_settings: WRITE_SETTINGS });
  }

  async check(d: Destination, secret: string): Promise<void> {
    await this.client.command({ query: checkSql(d, secret), clickhouse_settings: WRITE_SETTINGS });
  }
}

/**
 * An error as the customer may see it: without the keys (in case ClickHouse echoes them), on one line, at
 * most 300 characters.
 */
export function cleanError(err: unknown, ...secrets: string[]): string {
  let text = err instanceof Error ? err.message : String(err);
  for (const s of secrets) if (s) text = text.split(s).join("***");
  text = text.replace(/\s+/g, " ").trim();
  return text.length > 300 ? `${text.slice(0, 297)}...` : text || "Unknown error";
}
