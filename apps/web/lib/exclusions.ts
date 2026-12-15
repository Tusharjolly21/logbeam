import "server-only";
import { createMemoryExclusionStore, createPostgresExclusionStore, type ExclusionStore } from "@logbeam/sites";
import { poolFor } from "./db";

const g = globalThis as { __logbeamExclusions?: ExclusionStore };

/** Postgres when DATABASE_URL is set (apply db/postgres/029_site_exclusions.sql and 040_auto_own_visits.sql), memory in demo mode. */
export function getExclusionStore(env: NodeJS.ProcessEnv = process.env): ExclusionStore {
  if (g.__logbeamExclusions) return g.__logbeamExclusions;
  if (env.DATABASE_URL) g.__logbeamExclusions = createPostgresExclusionStore(poolFor(env.DATABASE_URL));
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamExclusions = createMemoryExclusionStore();
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamExclusions;
}
