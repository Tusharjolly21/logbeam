import "server-only";
import { withPublicDemo } from "../demo/public-demo";
import { poolFor } from "../db";
import { MemorySegmentStore } from "./memory-store";
import { PostgresSegmentStore } from "./postgres-store";
import type { SegmentStore } from "./types";

export type { NewSegment, SaveSegmentResult, Segment, SegmentStore } from "./types";

const g = globalThis as { __logbeamSegments?: SegmentStore };

/** Postgres when DATABASE_URL is set (apply db/postgres/028_segments.sql); in memory in demo mode. */
export function getSegmentStore(env: NodeJS.ProcessEnv = process.env): SegmentStore {
  if (g.__logbeamSegments) return g.__logbeamSegments;
  if (env.DATABASE_URL) g.__logbeamSegments = withPublicDemo<SegmentStore>(new PostgresSegmentStore(poolFor(env.DATABASE_URL)), () => new MemorySegmentStore(), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamSegments = new MemorySegmentStore();
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamSegments;
}
