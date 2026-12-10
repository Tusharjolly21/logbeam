import "server-only";
import { withPublicDemo } from "../demo/public-demo";
import { poolFor } from "../db";
import { withDemoFunnels } from "./demo";
import { MemoryFunnelStore } from "./memory-store";
import { PostgresFunnelStore } from "./postgres-store";
import type { FunnelStore } from "./types";

export type { Funnel, FunnelStep, FunnelStore, NewFunnel } from "./types";
export { MAX_FUNNELS_PER_SITE, MAX_STEPS, MIN_STEPS } from "./types";

const g = globalThis as { __logbeamFunnels?: FunnelStore };

/** Postgres when DATABASE_URL is set (apply db/postgres/006_funnels.sql); in memory with a sample funnel in demo mode. */
export function getFunnelStore(env: NodeJS.ProcessEnv = process.env): FunnelStore {
  if (g.__logbeamFunnels) return g.__logbeamFunnels;
  if (env.DATABASE_URL) g.__logbeamFunnels = withPublicDemo<FunnelStore>(new PostgresFunnelStore(poolFor(env.DATABASE_URL)), () => withDemoFunnels(new MemoryFunnelStore()), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamFunnels = withDemoFunnels(new MemoryFunnelStore());
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamFunnels;
}
