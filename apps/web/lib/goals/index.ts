import "server-only";
import { withPublicDemo } from "../demo/public-demo";
import { poolFor } from "../db";
import { MemoryGoalStore } from "./memory-store";
import { PostgresGoalStore } from "./postgres-store";
import { withDemoGoals } from "./demo";
import type { GoalStore } from "./types";

export type { CreateResult, Goal, GoalKind, GoalMatcher, GoalStore, NewGoal } from "./types";
export { MAX_GOALS_PER_SITE } from "./types";

const g = globalThis as { __logbeamGoals?: GoalStore };

/** Postgres when DATABASE_URL is set (apply db/postgres/004_goals.sql); in memory with sample goals in demo mode. */
export function getGoalStore(env: NodeJS.ProcessEnv = process.env): GoalStore {
  if (g.__logbeamGoals) return g.__logbeamGoals;
  if (env.DATABASE_URL) g.__logbeamGoals = withPublicDemo<GoalStore>(new PostgresGoalStore(poolFor(env.DATABASE_URL)), () => withDemoGoals(new MemoryGoalStore()), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamGoals = withDemoGoals(new MemoryGoalStore());
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamGoals;
}
