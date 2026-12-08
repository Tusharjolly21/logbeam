import "server-only";
import { randomBytes } from "node:crypto";
import { createMemoryRateLimiter } from "@logbeam/mcp";
import { createSecretBox, parseSecretKey, type SecretBox } from "@logbeam/sites";
import { poolFor } from "../db";
import { accessTokens } from "../mcp";
import { createAuthenticator } from "../mcp-core";
import { createWarehouseApi } from "./api";
import { createWarehouseEngine } from "./engine";
import { createMemoryWarehouseStore } from "./memory-store";
import { createPostgresWarehouseStore } from "./postgres-store";
import { setUpExport } from "./setup";
import type { WarehouseStore } from "./types";
import { ClickHouseFileWriter, type FileWriter } from "./writer";

type Handler = (req: Request) => Promise<Response>;
const g = globalThis as unknown as { __logbeamWarehouse?: { store: WarehouseStore; box: SecretBox | null; writer: FileWriter }; __logbeamWarehouseApi?: Handler };

/** In demo mode files are not written anywhere: the check passes and nights do nothing. */
const noWriter: FileWriter = { async writeDay() {}, async check() {} };

/**
 * Postgres (db/postgres/031_warehouse_exports.sql) and ClickHouse writing the files when DATABASE_URL and
 * CLICKHOUSE_URL are set; memory in demo mode. Keys are sealed with LOGBEAM_SECRETS_KEY; without it no export
 * can be set up.
 */
function warehouse(env: NodeJS.ProcessEnv = process.env) {
  if (!g.__logbeamWarehouse) {
    if (env.DATABASE_URL) {
      const key = parseSecretKey(env.LOGBEAM_SECRETS_KEY);
      g.__logbeamWarehouse = {
        store: createPostgresWarehouseStore(poolFor(env.DATABASE_URL)),
        box: key ? createSecretBox(key) : null,
        writer: env.CLICKHOUSE_URL ? ClickHouseFileWriter.fromEnv(env) : noWriter,
      };
    } else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamWarehouse = { store: createMemoryWarehouseStore(), box: createSecretBox(randomBytes(32)), writer: noWriter };
    else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  }
  return g.__logbeamWarehouse;
}

/** The hourly job behind /api/cron/warehouse-export, or null when no secrets key is set (nothing can be opened). */
export function warehouseExports() {
  const { store, box, writer } = warehouse();
  return box ? createWarehouseEngine({ store, writer, box }) : null;
}

/** /api/v1/exports. 30 requests an hour per token: each setup writes a check file. */
export function warehouseApi(): Handler {
  if (!g.__logbeamWarehouseApi) {
    const { store, box, writer } = warehouse();
    g.__logbeamWarehouseApi = createWarehouseApi({ auth: createAuthenticator(accessTokens()), store, writer, box, limiter: createMemoryRateLimiter(30, 3_600_000) });
  }
  return g.__logbeamWarehouseApi;
}

/** For the site's Warehouse export settings screen: callers check the site and the person's role first. */
export function siteWarehouse() {
  const { store, box, writer } = warehouse();
  return {
    /** Exports need LOGBEAM_SECRETS_KEY to seal the secret key. */
    ready: box !== null,
    get: (siteId: string) => store.get(siteId),
    setUp: (siteId: string, body: Record<string, unknown>) => setUpExport({ store, writer, box }, siteId, body),
    remove: (siteId: string) => store.remove(siteId),
  };
}
