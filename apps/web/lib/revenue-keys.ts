import "server-only";
import {
  createMemoryRevenueKeyStore,
  createPostgresRevenueKeyStore,
  createRevenueKeyService,
  type RevenueKeyService,
} from "@logbeam/sites";
import { poolFor } from "./db";
import { siteStore } from "./sites";

const g = globalThis as unknown as { __logbeamRevenueKeys?: RevenueKeyService };

/** Revenue keys in Postgres (db/postgres/007_revenue_keys.sql), or in memory in demo mode, where no collector reads them. */
export function revenueKeys(env: Record<string, string | undefined> = process.env): RevenueKeyService {
  if (!g.__logbeamRevenueKeys) {
    const store = env.DATABASE_URL
      ? createPostgresRevenueKeyStore(poolFor(env.DATABASE_URL))
      : createMemoryRevenueKeyStore(async (id) => ({ id, mode: "product", allowedOrigins: [] }));
    g.__logbeamRevenueKeys = createRevenueKeyService(siteStore(), store);
  }
  return g.__logbeamRevenueKeys;
}
