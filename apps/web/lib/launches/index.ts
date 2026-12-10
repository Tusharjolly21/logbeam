import "server-only";
import { withPublicDemo } from "../demo/public-demo";
import { poolFor } from "../db";
import { getGoalStore } from "../goals";
import { siteStore } from "../sites";
import { getStatsSource } from "../stats";
import { withDemoLaunches } from "./demo";
import { MemoryLaunchStore } from "./memory-store";
import { PostgresLaunchStore } from "./postgres-store";
import { loadLaunchRoom, type LaunchRoom } from "./room";
import type { Launch, LaunchStore } from "./types";

export type { Launch, LaunchStore, NewLaunch, Platform } from "./types";
export { DURATIONS, PLATFORMS } from "./types";
export { phaseOf, recapSentence, type LaunchRoom, type Phase } from "./room";

const g = globalThis as { __logbeamLaunches?: LaunchStore };

/** Postgres when DATABASE_URL is set (apply db/postgres/032_launches.sql); in memory with sample launches in demo mode. */
export function getLaunchStore(env: NodeJS.ProcessEnv = process.env): LaunchStore {
  if (g.__logbeamLaunches) return g.__logbeamLaunches;
  if (env.DATABASE_URL) g.__logbeamLaunches = withPublicDemo<LaunchStore>(new PostgresLaunchStore(poolFor(env.DATABASE_URL)), () => sampleLaunches(env), env);
  else if (env.LOGBEAM_DEMO_DATA === "1") g.__logbeamLaunches = sampleLaunches(env);
  else throw new Error("No database configured: set DATABASE_URL (or LOGBEAM_DEMO_DATA=1 for an in-memory store)");
  return g.__logbeamLaunches;
}

/** The sample launches, for demo mode and the public demo. Each one counts sign-ups with the sample sign-up goal. */
function sampleLaunches(env: NodeJS.ProcessEnv): LaunchStore {
  const signup = async (siteId: string) => (await getGoalStore(env).list(siteId)).find((x) => x.kind === "event" && x.match === "signup")?.id ?? null;
  return withDemoLaunches(new MemoryLaunchStore(), signup);
}

/** The room of one launch, read now: the stats the dashboard uses, and the launch's sign-up goal if it still exists. */
export async function roomFor(launch: Launch, timeZone: string, now: Date = new Date()): Promise<LaunchRoom> {
  const goal = launch.goalId ? ((await getGoalStore().list(launch.siteId)).find((x) => x.id === launch.goalId) ?? null) : null;
  return loadLaunchRoom({ stats: getStatsSource(), goal }, launch, now, timeZone);
}

export interface Recap {
  launch: Launch;
  site: { id: string; name: string; domain: string; timezone: string };
  room: LaunchRoom;
}

/** A shared recap by its link's secret, or null when no launch is shared under it (never shared, or turned off). */
export async function recapFor(token: string, now: Date = new Date()): Promise<Recap | null> {
  // Tokens are 43 base64url characters; anything else cannot match, so skip the query.
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const launch = await getLaunchStore().byToken(token);
  if (!launch) return null;
  const site = await siteStore().getById(launch.siteId);
  if (!site) return null;
  const room = await roomFor(launch, site.timezone, now);
  return { launch, site: { id: site.id, name: site.name, domain: site.domain, timezone: site.timezone }, room };
}
