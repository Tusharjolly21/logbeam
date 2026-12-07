import "server-only";
import { billing } from "../billing";
import { siteDirectory } from "../sites";
import { ClickHouseEventPurger } from "./clickhouse";
import { runRetention } from "./job";
import { retentionPolicy } from "./policy";
import type { EventPurger, RetentionReport } from "./types";

export type { EventPurger, RetentionReport } from "./types";

// One client per server process, kept across dev hot reloads.
const g = globalThis as unknown as { __logbeamPurger?: EventPurger | null };

/** Deletes stored events; null when no event store is configured (demo mode keeps sample data in memory). */
export function eventPurger(env: NodeJS.ProcessEnv = process.env): EventPurger | null {
  if (g.__logbeamPurger === undefined) g.__logbeamPurger = env.CLICKHOUSE_URL ? ClickHouseEventPurger.fromEnv(env) : null;
  return g.__logbeamPurger;
}

/** A retention run wired to this deployment's sites, billing and ClickHouse; null without ClickHouse. */
export function retentionRun(env: NodeJS.ProcessEnv = process.env): (() => Promise<RetentionReport>) | null {
  const purger = eventPurger(env);
  if (!purger) return null;
  return () => runRetention({ sites: siteDirectory(), purger, policy: retentionPolicy(billing(), env), now: new Date() });
}
