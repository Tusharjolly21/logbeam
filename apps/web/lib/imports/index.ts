import "server-only";
import { clickHouseClient } from "../clickhouse-client";
import { poolFor } from "../db";
import { ClickHouseImportRemover } from "./clickhouse";
import { MemoryImportStore } from "./memory-store";
import { PostgresImportStore } from "./postgres-store";
import { createImportService, type ImportService } from "./service";
import type { ImportedEventRemover, ImportStore } from "./types";

export type { ImportSource, ImportStatus, SiteImport } from "./types";
export { IMPORT_SOURCES } from "./types";

const g = globalThis as { __logbeamImports?: ImportService | null };

/** The secret importd checks upload tokens with must be long enough to be a real secret. */
export const MIN_SECRET_LENGTH = 32;

/**
 * Imports are on when LOGBEAM_IMPORT_SECRET is set (the same value as importd's). Jobs live in Postgres
 * (db/postgres/024_site_imports.sql), or in memory in demo mode, where nothing can be uploaded for real.
 * LOGBEAM_IMPORT_URL is importd's address (https://import.logbeam.io by default).
 */
export function imports(env: NodeJS.ProcessEnv = process.env): ImportService | null {
  if (g.__logbeamImports !== undefined) return g.__logbeamImports;
  const secret = env.LOGBEAM_IMPORT_SECRET ?? "";
  let parts: { store: ImportStore; remover: ImportedEventRemover } | null = null;
  if (secret.length >= MIN_SECRET_LENGTH) {
    if (env.DATABASE_URL && env.CLICKHOUSE_URL) {
      parts = {
        store: new PostgresImportStore(poolFor(env.DATABASE_URL)),
        remover: new ClickHouseImportRemover(clickHouseClient(env, { timeoutMs: 60_000, readonly: false })),
      };
    } else if (env.LOGBEAM_DEMO_DATA === "1") {
      parts = { store: new MemoryImportStore(), remover: { removeImport: async () => {} } };
    }
  }
  g.__logbeamImports = parts ? createImportService({ ...parts, secret, uploadUrl: env.LOGBEAM_IMPORT_URL || "https://import.logbeam.io" }) : null;
  return g.__logbeamImports;
}
